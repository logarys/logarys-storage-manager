import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from "@nestjs/common";
import { Collection, Db, MongoClient } from "mongodb";

@Injectable()
export class MongoDbService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(MongoDbService.name);
  private client: MongoClient | null = null;
  private db: Db | null = null;

  async onModuleInit(): Promise<void> {
    const uri = process.env.MONGODB_URI ?? "mongodb://localhost:27017";
    const database = process.env.MONGODB_DATABASE ?? "logarys";
    this.client = new MongoClient(uri, { ignoreUndefined: true });
    await this.client.connect();
    this.db = this.client.db(database);
    this.logger.log(`Connected to MongoDB database "${database}"`);
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.client) await this.client.close();
    this.client = null;
    this.db = null;
  }

  getDb(): Db {
    if (!this.db) throw new Error("MongoDB is not initialized");
    return this.db;
  }

  getCollection<T extends object = object>(name: string): Collection<T> {
    return this.getDb().collection<T>(name);
  }
}
