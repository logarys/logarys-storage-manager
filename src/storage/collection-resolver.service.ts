import { Injectable } from "@nestjs/common";
import { StorageConfig } from "../config/storage-config.types";
import { ResolvedLogCollection } from "./storage.types";

@Injectable()
export class CollectionResolverService {
  resolve(date: Date, config: StorageConfig): ResolvedLogCollection {
    const prefix = config.mongodb.collectionPrefix;
    switch (config.rotation.period) {
      case "hourly":
        return this.resolveHourly(date, prefix);
      case "weekly":
        return this.resolveWeekly(date, prefix);
      case "monthly":
        return this.resolveMonthly(date, prefix);
      case "daily":
      default:
        return this.resolveDaily(date, prefix);
    }
  }
  private resolveHourly(date: Date, prefix: string): ResolvedLogCollection {
    const y = date.getUTCFullYear(),
      m = date.getUTCMonth(),
      d = date.getUTCDate(),
      h = date.getUTCHours();
    return {
      name: `${prefix}_${y}_${this.pad(m + 1)}_${this.pad(d)}_${this.pad(h)}`,
      period: "hourly",
      periodStart: new Date(Date.UTC(y, m, d, h)),
      periodEnd: new Date(Date.UTC(y, m, d, h + 1)),
    };
  }
  private resolveDaily(date: Date, prefix: string): ResolvedLogCollection {
    const y = date.getUTCFullYear(),
      m = date.getUTCMonth(),
      d = date.getUTCDate();
    return {
      name: `${prefix}_${y}_${this.pad(m + 1)}_${this.pad(d)}`,
      period: "daily",
      periodStart: new Date(Date.UTC(y, m, d)),
      periodEnd: new Date(Date.UTC(y, m, d + 1)),
    };
  }
  private resolveWeekly(date: Date, prefix: string): ResolvedLogCollection {
    const normalized = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    );
    const day = normalized.getUTCDay() || 7;
    normalized.setUTCDate(normalized.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(normalized.getUTCFullYear(), 0, 1));
    const week = Math.ceil(
      ((normalized.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
    );
    const y = normalized.getUTCFullYear();
    const periodStart = this.getIsoWeekStart(y, week);
    const periodEnd = new Date(periodStart);
    periodEnd.setUTCDate(periodEnd.getUTCDate() + 7);
    return {
      name: `${prefix}_${y}_W${this.pad(week)}`,
      period: "weekly",
      periodStart,
      periodEnd,
    };
  }
  private resolveMonthly(date: Date, prefix: string): ResolvedLogCollection {
    const y = date.getUTCFullYear(),
      m = date.getUTCMonth();
    return {
      name: `${prefix}_${y}_${this.pad(m + 1)}`,
      period: "monthly",
      periodStart: new Date(Date.UTC(y, m, 1)),
      periodEnd: new Date(Date.UTC(y, m + 1, 1)),
    };
  }
  private getIsoWeekStart(year: number, week: number): Date {
    const simple = new Date(Date.UTC(year, 0, 1 + (week - 1) * 7));
    const day = simple.getUTCDay();
    const start = new Date(simple);
    if (day <= 4)
      start.setUTCDate(simple.getUTCDate() - simple.getUTCDay() + 1);
    else start.setUTCDate(simple.getUTCDate() + 8 - simple.getUTCDay());
    start.setUTCHours(0, 0, 0, 0);
    return start;
  }
  private pad(value: number): string {
    return value.toString().padStart(2, "0");
  }
}
