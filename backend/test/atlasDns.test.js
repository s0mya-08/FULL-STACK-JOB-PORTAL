import test from "node:test";
import assert from "node:assert/strict";
import { atlasSeedUri, resolveAtlasUri } from "../utils/atlasDns.js";

const uri = "mongodb+srv://user:p%40ss@cluster.demo.mongodb.net/jobportal?retryWrites=true";
const records = {
  servers: [
    { NameTarget: "node1.demo.mongodb.net.", Port: 27017 },
    { NameTarget: "node2.demo.mongodb.net", Port: 27017 }
  ],
  txt: "authSource=admin&replicaSet=atlas-demo&tls=false&other=ignored"
};

test("Windows discovery preserves encoded credentials, database, replica set and TLS", () => {
  const [base, options] = atlasSeedUri(uri, records).split("?");
  assert.equal(base, "mongodb://user:p%40ss@node1.demo.mongodb.net:27017,node2.demo.mongodb.net:27017/jobportal");
  assert.deepEqual(Object.fromEntries(new URLSearchParams(options)), {
    authSource: "admin", replicaSet: "atlas-demo", retryWrites: "true", tls: "true"
  });
});

test("Windows discovery rejects unrelated or empty server records", () => {
  assert.throws(() => atlasSeedUri(uri, { servers: [{ NameTarget: "other.invalid", Port: 27017 }] }));
  assert.throws(() => atlasSeedUri(uri, { servers: [] }));
});

test("Local MongoDB bypasses Atlas discovery", async () => {
  const local = "mongodb://127.0.0.1:27017/jobportal";
  assert.equal(await resolveAtlasUri(local), local);
});
