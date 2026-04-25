import { Db, MongoClient } from "mongodb";

interface TestCollectionMetadata {
  _id: string;
  name: string;
  period: "daily";
  periodStart: Date;
  periodEnd: Date;
  status: "active" | "closed" | "dropped" | "error";
  indexesVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

export class MongoTestHelper {
  private client: MongoClient | null = null;

  constructor(
    private readonly uri: string,
    private readonly database: string,
  ) {}

  async connect(): Promise<void> {
    this.client = new MongoClient(this.uri, {
      ignoreUndefined: true,
    });

    await this.client.connect();
  }

  async disconnect(): Promise<void> {
    if (!this.client) {
      return;
    }

    await this.client.close();
    this.client = null;
  }

  db(): Db {
    if (!this.client) {
      throw new Error("MongoTestHelper is not connected");
    }

    return this.client.db(this.database);
  }

  async resetDatabase(): Promise<void> {
    await this.db().dropDatabase();
  }

  async countDocuments(collectionName: string): Promise<number> {
    return this.db().collection(collectionName).countDocuments();
  }

  async collectionExists(collectionName: string): Promise<boolean> {
    const collections = await this.db()
      .listCollections({ name: collectionName }, { nameOnly: true })
      .toArray();

    return collections.length > 0;
  }

  async insertOldCollectionMetadata(collectionName: string): Promise<void> {
    const collection = this.db().collection<TestCollectionMetadata>(
      "logarys_storage_collections",
    );

    await collection.insertOne({
      _id: collectionName,
      name: collectionName,
      period: "daily",
      periodStart: new Date("2000-01-01T00:00:00.000Z"),
      periodEnd: new Date("2000-01-02T00:00:00.000Z"),
      status: "active",
      indexesVersion: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  async createCollectionWithDocument(collectionName: string): Promise<void> {
    await this.db()
      .collection(collectionName)
      .insertOne({
        createdAt: new Date("2000-01-01T12:00:00.000Z"),
        receivedAt: new Date("2000-01-01T12:00:00.000Z"),
        level: "info",
        payload: {
          statusCode: 200,
        },
      });
  }
}
