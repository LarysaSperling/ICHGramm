import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";

import api from "../api/axios";
import { useAuth } from "../context/AuthContext";

import logo from "../assets/logos/ichgram-logo.svg";

import PasswordInput from "../components/ui/PasswordInput";
import getUsernameError from "../utils/getUsernameError";
import "../styles/auth.css";

const Register = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [formData, setFormData] = useState({
    email: "",
    fullName: "",
    username: "",
    password: "",
  });

  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setError("");

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");

    if (
      !formData.email.trim() ||
      !formData.fullName.trim() ||
      !formData.username.trim() ||
      !formData.password.trim()
    ) {
      setError("Please fill in all fields.");
      return;
    }

    const usernameError = getUsernameError(
      formData.username.trim(),
    );

    if (usernameError) {
      setError(usernameError);
      return;
    }

    if (formData.password.length < 6) {
      setError(
        "Password must be at least 6 characters."
      );
      return;
    }

    setIsLoading(true);

    try {
      const { data } = await api.post(
        "/auth/register",
        formData
      );

      login(data);

      navigate("/home", {
        replace: true,
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Registration failed"
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-content">
        <form
          className="auth-card"
          onSubmit={handleSubmit}
        >
          <img
            className="auth-logo"
            src={logo}
            alt="ICHGramm"
          />

          <p className="auth-subtitle">
            Sign up to see photos and videos from
            your friends.
          </p>

          <input
            type="email"
            name="email"
            placeholder="Email"
            value={formData.email}
            onChange={handleChange}
            autoComplete="email"
            disabled={isLoading}
          />

          <input
            type="text"
            name="fullName"
            placeholder="Full Name"
            value={formData.fullName}
            onChange={handleChange}
            autoComplete="name"
            disabled={isLoading}
          />

          <input
            type="text"
            name="username"
            placeholder="Username"
            value={formData.username}
            onChange={handleChange}
            autoComplete="username"
            disabled={isLoading}
          />

          <PasswordInput
            name="password"
            placeholder="Password"
            value={formData.password}
            onChange={handleChange}
            autoComplete="new-password"
            disabled={isLoading}
          />

          {error && (
            <p
              className="auth-error"
              role="alert"
              aria-live="polite"
            >
              {error}
            </p>
          )}

          <p className="auth-info">
            People who use our service may have
            uploaded your contact information to
            ICHGramm.{" "}
            <a href="#">Learn More</a>
          </p>

          <p className="auth-terms">
            By signing up, you agree to our{" "}
            <a href="#">Terms</a>,{" "}
            <a href="#">Privacy Policy</a> and{" "}
            <a href="#">
              Cookies Policy
            </a>
            .
          </p>

          <button
            type="submit"
            disabled={isLoading}
          >
            {isLoading
              ? "Signing up..."
              : "Sign up"}
          </button>
        </form>

        <div className="auth-switch">
          <p>
            Have an account?{" "}
            <Link to="/login">
              Log in
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
};

export default Register;