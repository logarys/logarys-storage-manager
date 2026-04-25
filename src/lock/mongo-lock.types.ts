export interface MongoLock {
  _id: string;
  ownerId: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}
export interface AcquiredMongoLock {
  name: string;
  ownerId: string;
  expiresAt: Date;
}
