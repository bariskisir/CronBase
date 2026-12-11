import { Router, type Response } from "express";
import type {
  SqliteDropAllTablesResult,
  SqliteQueryResult,
  SqliteTableInfo,
  SqliteTableRows,
} from "../../shared/types/api.js";
import { projectDatabasePath } from "../config/paths.js";
import { projectDatabase } from "../db/projectDatabase.js";
import { badRequest, notFound, param, parse } from "../http/httpErrors.js";
import { paginationSchema, sqlQuerySchema } from "../http/schemas.js";
import { logger } from "../logger/appLogger.js";
import { requireProject } from "./projectRoutes.js";

export const sqliteRoutes = Router({ mergeParams: true });

function downloadFileName(projectName: string, projectId: string): string {
  const base = projectName
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "");
  return `${base || projectId}.sqlite`;
}

sqliteRoutes.get("/download", (request, response) => {
  const project = requireProject(request);
  projectDatabase.checkpoint(project.id);
  response.download(projectDatabasePath(project.id), downloadFileName(project.name, project.id));
});

sqliteRoutes.get("/tables", (request, response: Response<SqliteTableInfo[]>) => {
  response.json(projectDatabase.listTables(requireProject(request).id));
});

sqliteRoutes.get("/tables/:table", (request, response: Response<SqliteTableRows>) => {
  const project = requireProject(request);
  const table = param(request, "table");
  if (!projectDatabase.tableExists(project.id, table)) throw notFound("Table not found");
  const { limit, offset } = parse(paginationSchema, request.query);
  response.json(projectDatabase.readTable(project.id, table, limit, offset));
});

sqliteRoutes.delete("/tables", (request, response: Response<SqliteDropAllTablesResult>) => {
  const project = requireProject(request);
  try {
    const dropped = projectDatabase.dropAllTables(project.id);
    logger.info("SQLite tables dropped", { projectId: project.id, dropped });
    response.json({ dropped });
  } catch (error) {
    throw badRequest(error instanceof Error ? error.message : String(error));
  }
});

sqliteRoutes.post("/query", (request, response: Response<SqliteQueryResult>) => {
  const project = requireProject(request);
  const { sql } = parse(sqlQuerySchema, request.body);
  try {
    const result = projectDatabase.runQuery(project.id, sql);
    logger.debug("SQLite query executed", { projectId: project.id, kind: result.kind });
    response.json(result);
  } catch (error) {
    throw badRequest(error instanceof Error ? error.message : String(error));
  }
});
