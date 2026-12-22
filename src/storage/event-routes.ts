import { Collection } from "mongodb";
import { StorageConfig } from "../config/storage-config.types";
import { MongoDbService } from "../mongodb/mongodb.service";
import { CollectionResolverService } from "./collection-resolver.service";
import { ResolvedLogCollection, StoredLog } from "./storage.types";

interface EventRoute extends ResolvedLogCollection {
  _id: string;
  expiresAt?: Date;
}

// Once a key has been routed, retries must keep using that partition, even if a
// new HTTP attempt was received after midnight or rotation settings changed.
// A route is never proof that the corresponding document was committed.
export class EventRoutes {
  constructor(
    private readonly db: MongoDbService,
    private readonly resolver: CollectionResolverService,
  ) {}
  private get collection(): Collection<EventRoute> {
    return this.db.getCollection<EventRoute>("logarys_storage_event_routes");
  }
  async setup(): Promise<void> {
    await this.collection.createIndex(
      { expiresAt: 1 },
      { expireAfterSeconds: 0 },
    );
  }

  async group(logs: StoredLog[], config: StorageConfig) {
    const proposed = new Map<string, EventRoute>();
    for (const log of logs) {
      if (proposed.has(log.eventId)) continue;
      const partition = this.resolver.resolve(
        log[config.rotation.dateField],
        config,
      );
      // Include the next daily maintenance window. Disabled retention has no TTL.
      const expiresAt = config.retention.enabled
        ? new Date(
            Math.max(Date.now(), partition.periodEnd.getTime()) +
              (config.retention.retentionDays + 1) * 86400000,
          )
        : undefined;
      proposed.set(log.eventId, { ...partition, _id: log.eventId, expiresAt });
    }
    const routes = [...proposed.values()];
    const result = await this.collection.bulkWrite(
      routes.map((route) => ({
        updateOne: {
          filter: { _id: route._id },
          update: { $setOnInsert: route },
          upsert: true,
        },
      })),
      { ordered: false, writeConcern: config.mongodb.writeConcern },
    );
    const retryIds = routes
      .filter((_, index) => !(index in result.upsertedIds))
      .map((item) => item._id);
    if (retryIds.length) {
      const known = await this.collection
        .find({ _id: { $in: retryIds } })
        .toArray();
      if (known.length !== retryIds.length)
        throw new Error("Missing stored route");
      for (const existing of known) proposed.set(existing._id, existing);
    }
    const groups = new Map<
      string,
      { resolved: ResolvedLogCollection; logs: StoredLog[] }
    >();
    for (const log of logs) {
      const resolved = proposed.get(log.eventId)!;
      const group = groups.get(resolved.name);
      if (group) group.logs.push(log);
      else groups.set(resolved.name, { resolved, logs: [log] });
    }
    return groups;
  }
}
