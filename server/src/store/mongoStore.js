const mongoose = require('mongoose');
const Service = require('../models/Service');
const ChangeEvent = require('../models/ChangeEvent');
const Incident = require('../models/Incident');
const { buildSeed } = require('../services/seedData');

function normalise(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  obj.id = String(obj._id);
  delete obj._id;
  delete obj.__v;
  if (obj.service) obj.service = String(obj.service);
  if (Array.isArray(obj.dependencies)) obj.dependencies = obj.dependencies.map(String);
  if (Array.isArray(obj.checklist)) {
    obj.checklist = obj.checklist.map((item) => ({
      id: item._id ? String(item._id) : undefined,
      label: item.label,
      done: Boolean(item.done),
    }));
  }
  return obj;
}

/** MongoDB-backed store, used when MONGODB_URI is provided and reachable. */
class MongoStore {
  constructor(uri) {
    this.mode = 'mongodb';
    this.dbConnected = false;
    this.uri = uri;
  }

  async init() {
    await mongoose.connect(this.uri, { serverSelectionTimeoutMS: 5000 });
    this.dbConnected = true;
    const count = await Service.countDocuments();
    if (count === 0) await this.seed();
  }

  async listServices() {
    const docs = await Service.find().sort({ name: 1 });
    return docs.map(normalise);
  }

  async getService(id) {
    if (!mongoose.isValidObjectId(id)) return null;
    return normalise(await Service.findById(id));
  }

  async createService(data) {
    return normalise(await Service.create(data));
  }

  async listChanges() {
    const docs = await ChangeEvent.find().sort({ occurredAt: -1 });
    return docs.map(normalise);
  }

  async createChange(data) {
    return normalise(await ChangeEvent.create(data));
  }

  async listIncidents() {
    const docs = await Incident.find().sort({ startedAt: -1 });
    return docs.map(normalise);
  }

  async getIncident(id) {
    if (!mongoose.isValidObjectId(id)) return null;
    return normalise(await Incident.findById(id));
  }

  async createIncident(data) {
    return normalise(await Incident.create(data));
  }

  async updateIncident(id, patch) {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await Incident.findByIdAndUpdate(id, patch, { new: true });
    return normalise(doc);
  }

  async seed() {
    await Promise.all([
      Service.deleteMany({}),
      ChangeEvent.deleteMany({}),
      Incident.deleteMany({}),
    ]);
    const seed = buildSeed(new Date());
    const idByKey = {};
    const created = [];
    for (const svc of seed.services) {
      const { key, dependencyKeys, ...rest } = svc;
      const doc = await Service.create({ ...rest, dependencies: [] });
      idByKey[key] = doc._id;
      created.push({ doc, dependencyKeys });
    }
    for (const { doc, dependencyKeys } of created) {
      doc.dependencies = dependencyKeys.map((k) => idByKey[k]);
      await doc.save();
    }
    for (const change of seed.changes) {
      const { serviceKey, ...rest } = change;
      await ChangeEvent.create({ ...rest, service: idByKey[serviceKey] });
    }
    for (const incident of seed.incidents) {
      const { serviceKey, ...rest } = incident;
      await Incident.create({ ...rest, service: idByKey[serviceKey] });
    }
    return {
      services: seed.services.length,
      changes: seed.changes.length,
      incidents: seed.incidents.length,
    };
  }
}

module.exports = { MongoStore };
