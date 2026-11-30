import { MongoMemoryServer } from "mongodb-memory-server-core";

// One throwaway MongoDB for the whole run, on a random free port. Every
// test file uses its own database in it (tests/setup.js). The first run
// downloads the mongod binary; MONGOMS_SYSTEM_BINARY uses a local one.
export default async function setup(project) {
  const mongod = await MongoMemoryServer.create();

  project.provide("mongoUri", mongod.getUri());

  return () => mongod.stop();
}
