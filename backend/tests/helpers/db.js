const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Chunk = require('../../src/models/chunk.model');
const Document = require('../../src/models/document.model');
const Usage = require('../../src/models/usage.model');

let mongod;

async function connect() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { serverSelectionTimeoutMS: 10000 });
  await Promise.all([Chunk.init(), Document.init(), Usage.init()]);
}

async function clear() {
  await Promise.all([Chunk.deleteMany({}), Document.deleteMany({}), Usage.deleteMany({})]);
}

async function disconnect() {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
}

module.exports = { connect, clear, disconnect };