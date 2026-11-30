import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  useLocation,
  useNavigate,
} from "react-router-dom";

import api from "../../api/axios";
import {
  getServerStatus,
  subscribeServerStatus,
} from "../../api/serverStatus";
import socket from "../../socket";
import { useAuth } from "../../context/AuthContext";

import Loader from "../ui/Loader";
import PostList from "../post/PostList";
import StoryList from "../story/StoryList";
import PostModal from "../post/PostModal";

import seenUpdatesIcon from "../../assets/icons/seen-updates.svg";

import "../../styles/feed.css";

const POSTS_LIMIT = 5;

const getFollowingUserId = (followItem) => {
  const following = followItem?.following;

  if (typeof following === "string") {
    return following;
  }

  return following?._id || null;
};

const mergeUniquePosts = (
  previousPosts,
  nextPosts,
) => {
  const postsMap = new Map();

  [...previousPosts, ...nextPosts].forEach(
    (post) => {
      if (post?._id) {
        postsMap.set(post._id, post);
      }
    },
  );

  return [...postsMap.values()];
};

const Feed = () => {
  const { user } = useAuth();
  const currentUserId = user?._id || null;

  const location = useLocation();
  const navigate = useNavigate();
  const createdPost = location.state?.createdPost;

  const [posts, setPosts] = useState([]);
  const [savedPostIds, setSavedPostIds] =
    useState([]);

  const [
    followingUserIds,
    setFollowingUserIds,
  ] = useState([]);

  // The last loaded page, 0 = none yet.
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] =
    useState(true);

  const [isLoading, setIsLoading] =
    useState(true);

  const [
    isLoadingMore,
    setIsLoadingMore,
  ] = useState(false);

  const [error, setError] = useState("");

  const [selectedPost, setSelectedPost] =
    useState(null);

  const observerRef = useRef(null);
  const loadMoreRef = useRef(null);

  const postsRequestRef = useRef(null);
  const loadedPagesRef = useRef(new Set());

  const loadSavedPosts =
    useCallback(async () => {
      try {
        const { data } = await api.get(
          "/users/saved",
        );

        const savedIds = Array.isArray(data)
          ? data
              .map((post) => post?._id)
              .filter(Boolean)
          : [];

        setSavedPostIds(savedIds);
      } catch (err) {
        console.error(
          err.response?.data?.message ||
            "Failed to load saved posts",
        );

        setSavedPostIds([]);
      }
    }, []);

  const loadFollowingUsers =
    useCallback(async () => {
      if (!currentUserId) {
        setFollowingUserIds([]);
        return;
      }

      try {
        const { data } = await api.get(
          `/follows/${currentUserId}/following`,
        );

        const followingIds = Array.isArray(data)
          ? data
              .map(getFollowingUserId)
              .filter(Boolean)
          : [];

        setFollowingUserIds(followingIds);
      } catch (err) {
        console.error(
          err.response?.data?.message ||
            "Failed to load following users",
        );

        setFollowingUserIds([]);
      }
    }, [currentUserId]);

  // One request for posts at a time: a call made meanwhile gets the
  // promise of the running request instead of sending another one.
  const loadPosts = useCallback(
    (pageNumber) => {
      if (postsRequestRef.current) {
        return postsRequestRef.current;
      }

      // The observer of the previous render may fire once more.
      if (
        pageNumber > 1 &&
        loadedPagesRef.current.has(pageNumber)
      ) {
        return Promise.resolve();
      }

      const request = async () => {
        try {
          setError("");

          if (pageNumber > 1) {
            setIsLoadingMore(true);
          }

          const { data } = await api.get(
            "/posts",
            {
              params: {
                page: pageNumber,
                limit: POSTS_LIMIT,
              },
            },
          );

          const nextPosts = Array.isArray(
            data?.posts,
          )
            ? data.posts
            : [];

          setPosts((previousPosts) =>
            pageNumber === 1
              ? mergeUniquePosts([], nextPosts)
              : mergeUniquePosts(
                  previousPosts,
                  nextPosts,
                ),
          );

          if (pageNumber === 1) {
            loadedPagesRef.current = new Set();
          }

          loadedPagesRef.current.add(pageNumber);

          setHasMore(Boolean(data?.hasMore));
          setPage(pageNumber);
        } catch (err) {
          setError(
            err.response?.data?.message ||
              "Failed to load posts",
          );
        } finally {
          postsRequestRef.current = null;
          setIsLoadingMore(false);
        }
      };

      postsRequestRef.current = request();

      return postsRequestRef.current;
    },
    [],
  );

  const loadFeed = useCallback(async () => {
    try {
      setIsLoading(true);

      await Promise.allSettled([
        loadPosts(1),
        loadSavedPosts(),
        loadFollowingUsers(),
      ]);
    } finally {
      setIsLoading(false);
    }
  }, [
    loadPosts,
    loadSavedPosts,
    loadFollowingUsers,
  ]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  // The failed page is always the one after the last loaded page. If
  // nothing is loaded yet, the saved posts and follows have most likely
  // failed too, so everything is loaded again.
  const retry = useCallback(() => {
    if (page === 0) {
      loadFeed();
    } else {
      loadPosts(page + 1);
    }
  }, [page, loadFeed, loadPosts]);

  // After an error nothing is repeated on its own, except one attempt
  // when the server is known to answer again: the wake-up check
  // succeeds or the socket (re)connects. Both are events, so a failed
  // attempt waits for the next one.
  useEffect(() => {
    if (!error) {
      return undefined;
    }

    const handleServerStatus = () => {
      if (getServerStatus() === "ready") {
        retry();
      }
    };

    const unsubscribe = subscribeServerStatus(
      handleServerStatus,
    );

    socket.on("connect", retry);

    return () => {
      unsubscribe();
      socket.off("connect", retry);
    };
  }, [error, retry]);

  // A post just created in CreatePost (passed in the navigation state).
  // If Home was already mounted under the create modal, nothing reloads
  // the feed, so the post is added on top here. If Home is mounted
  // fresh, the first page loads it anyway (mergeUniquePosts drops the
  // duplicate). The state is then cleared, so a page reload or
  // back/forward does not add the post again.
  useEffect(() => {
    if (!createdPost?._id) {
      return;
    }

    // A new post has no comments yet: an empty preview, so its card
    // does not request them (REVIEW M-2).
    setPosts((previousPosts) =>
      mergeUniquePosts(
        [
          {
            latestComments: [],
            commentsCount: 0,
            ...createdPost,
          },
        ],
        previousPosts,
      ),
    );

    navigate(
      `${location.pathname}${location.search}`,
      {
        replace: true,
        state: null,
      },
    );
  }, [
    createdPost,
    location.pathname,
    location.search,
    navigate,
  ]);

  // A new observer reports at once whether the loader is visible, and it
  // stays visible after a failed request. Without the error check every
  // failure immediately started the next request, hundreds of them while
  // the server was down.
  useEffect(() => {
    if (
      !loadMoreRef.current ||
      !hasMore ||
      isLoading ||
      isLoadingMore ||
      error ||
      page === 0
    ) {
      return undefined;
    }

    observerRef.current?.disconnect();

    observerRef.current =
      new IntersectionObserver(
        (entries) => {
          const firstEntry = entries[0];

          if (firstEntry.isIntersecting) {
            loadPosts(page + 1);
          }
        },
        {
          root: null,
          rootMargin: "200px",
          threshold: 0,
        },
      );

    observerRef.current.observe(
      loadMoreRef.current,
    );

    return () => {
      observerRef.current?.disconnect();
    };
  }, [
    error,
    hasMore,
    isLoading,
    isLoadingMore,
    loadPosts,
    page,
  ]);

  const handleAuthorFollowChange =
    useCallback(
      (
        nextFollowingStatus,
        authorId,
      ) => {
        if (!authorId) return;

        setFollowingUserIds(
          (previousIds) =>
            nextFollowingStatus
              ? [
                  ...new Set([
                    ...previousIds,
                    authorId,
                  ]),
                ]
              : previousIds.filter(
                  (userId) =>
                    userId !== authorId,
                ),
        );
      },
      [],
    );

  const handlePostChange = (
    updatedPost,
    options = {},
  ) => {
    const deletedPostId =
      options.deletedPostId;

    if (deletedPostId) {
      setPosts((previousPosts) =>
        previousPosts.filter(
          (post) =>
            post._id !== deletedPostId,
        ),
      );

      setSavedPostIds((previousIds) =>
        previousIds.filter(
          (postId) =>
            postId !== deletedPostId,
        ),
      );

      setSelectedPost(
        (previousPost) =>
          previousPost?._id ===
          deletedPostId
            ? null
            : previousPost,
      );

      return;
    }

    if (updatedPost?._id) {
      setPosts((previousPosts) =>
        previousPosts.map((post) =>
          post._id === updatedPost._id
            ? {
                ...post,
                ...updatedPost,
              }
            : post,
        ),
      );

      setSelectedPost(
        (previousPost) =>
          previousPost?._id ===
          updatedPost._id
            ? {
                ...previousPost,
                ...updatedPost,
              }
            : previousPost,
      );
    }

    if (
      typeof options.saved ===
        "boolean" &&
      updatedPost?._id
    ) {
      setSavedPostIds(
        (previousIds) =>
          options.saved
            ? [
                ...new Set([
                  ...previousIds,
                  updatedPost._id,
                ]),
              ]
            : previousIds.filter(
                (postId) =>
                  postId !==
                  updatedPost._id,
              ),
      );
    }
  };

  if (isLoading) {
    return <Loader />;
  }

  return (
    <section className="feed">
      <StoryList />

      {(posts.length > 0 || !error) && (
        <PostList
          posts={posts}
          savedPostIds={savedPostIds}
          followingUserIds={
            followingUserIds
          }
          onPostChange={handlePostChange}
          onOpenPost={setSelectedPost}
          onAuthorFollowChange={
            handleAuthorFollowChange
          }
        />
      )}

      {error && (
        <div className="feed-error" role="alert">
          <p>{error}</p>

          <button
            type="button"
            className="feed-retry"
            onClick={retry}
          >
            Try again
          </button>
        </div>
      )}

      {hasMore && !error && (
        <div
          ref={loadMoreRef}
          className="feed-infinite-loader"
        >
          {isLoadingMore && <Loader />}
        </div>
      )}

      {!hasMore && posts.length > 0 && (
        <div className="feed-end">
          <img
            className="feed-end-icon-image"
            src={seenUpdatesIcon}
            alt="Seen all updates"
          />

          <h3>
            You have seen all the updates
          </h3>

          <p>
            You have viewed all new
            publications
          </p>
        </div>
      )}

      {selectedPost && (
        <PostModal
          post={selectedPost}
          onClose={() =>
            setSelectedPost(null)
          }
          onPostChange={
            handlePostChange
          }
        />
      )}
    </section>
  );
};

export default Feed;