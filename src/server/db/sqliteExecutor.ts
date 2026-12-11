import { DatabaseSync, type SQLInputValue, type SQLOutputValue } from "node:sqlite";

export function openProjectDatabase(filePath: string): DatabaseSync {
  const db = new DatabaseSync(filePath);
  db.exec("PRAGMA auto_vacuum = FULL;");
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA synchronous = NORMAL;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA cache_size = -512;");
  db.exec("PRAGMA temp_store = FILE;");
  db.exec("PRAGMA mmap_size = 0;");
  db.exec("PRAGMA journal_size_limit = 1048576;");
  const autoVacuumRow = db.prepare("PRAGMA auto_vacuum").get() as { auto_vacuum?: number } | undefined;
  if (autoVacuumRow?.auto_vacuum !== 1) {
    db.exec("PRAGMA auto_vacuum = FULL; VACUUM;");
  }
  return db;
}

export type SqlParams = readonly SQLInputValue[] | Readonly<Record<string, SQLInputValue>>;

export type StatementResult =
  | { kind: "rows"; columns: string[]; rows: Record<string, SQLOutputValue>[] }
  | { kind: "changes"; changes: number; lastInsertRowid: number | null };

export function executeStatement(db: DatabaseSync, sql: string, params: SqlParams = []): StatementResult {
  const statement = db.prepare(sql);
  const columns = statement.columns().map((column) => column.name);
  const args: SQLInputValue[] = [];
  const named: Record<string, SQLInputValue> | null = Array.isArray(params)
    ? null
    : (params as Record<string, SQLInputValue>);
  if (Array.isArray(params)) args.push(...params);

  if (columns.length > 0) {
    const rows = (named ? statement.all(named) : statement.all(...args)) as Record<string, SQLOutputValue>[];
    return { kind: "rows", columns, rows };
  }

  const result = named ? statement.run(named) : statement.run(...args);
  const lastInsertRowid = Number(result.lastInsertRowid);
  return {
    kind: "changes",
    changes: Number(result.changes),
    lastInsertRowid: Number.isFinite(lastInsertRowid) && lastInsertRowid > 0 ? lastInsertRowid : null,
  };
}

/**
 * Splits a SQL script into individual statements while ignoring semicolons
 * inside string literals, quoted identifiers, comments and trigger bodies.
 */
function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let start = 0;
  let index = 0;
  let hasContent = false;
  let quote: "'" | '"' | "`" | "]" | null = null;
  let lineComment = false;
  let blockComment = false;
  let word = "";
  let triggerWords: string[] = [];
  let isTrigger = false;
  let triggerDepth = 0;

  const resetTrigger = () => {
    triggerWords = [];
    isTrigger = false;
    triggerDepth = 0;
  };

  const finishWord = () => {
    if (word === "") return;

    const token = word.toUpperCase();
    word = "";

    if (isTrigger) {
      if (token === "BEGIN" || token === "CASE") triggerDepth += 1;
      else if (token === "END" && triggerDepth > 0) triggerDepth -= 1;
      return;
    }

    if (triggerWords.includes("STOP")) return;

    if (triggerWords.length === 0) {
      triggerWords.push(token === "CREATE" ? token : "STOP");
      return;
    }

    if (triggerWords.length === 1) {
      if (token === "TRIGGER") {
        isTrigger = true;
        triggerWords = [];
      } else if (token === "TEMP" || token === "TEMPORARY") {
        triggerWords.push(token);
      } else {
        triggerWords.push("STOP");
      }
      return;
    }

    if (token === "TRIGGER") {
      isTrigger = true;
      triggerWords = [];
    } else {
      triggerWords.push("STOP");
    }
  };

  const push = (end: number) => {
    if (hasContent) {
      const statement = sql.slice(start, end).trim();
      if (statement) statements.push(statement);
    }
    start = end + 1;
    hasContent = false;
  };

  while (index < sql.length) {
    const char = sql.charAt(index);
    const next = sql.charAt(index + 1);

    if (lineComment) {
      if (char === "\n") lineComment = false;
      index += 1;
      continue;
    }

    if (blockComment) {
      if (char === "*" && next === "/") {
        blockComment = false;
        index += 2;
        continue;
      }
      index += 1;
      continue;
    }

    if (quote !== null) {
      if (char === quote) {
        if (next === quote && quote !== "]") {
          // Doubled quote escapes ('' or "" or ``).
          index += 2;
          continue;
        }
        quote = null;
      }
      index += 1;
      continue;
    }

    if (/[A-Za-z0-9_$]/.test(char)) {
      word += char;
      hasContent = true;
      index += 1;
      continue;
    }

    finishWord();

    if (char === "-" && next === "-") {
      lineComment = true;
      index += 2;
      continue;
    }

    if (char === "/" && next === "*") {
      blockComment = true;
      index += 2;
      continue;
    }

    if (char === "'" || char === '"' || char === "`") {
      quote = char;
      hasContent = true;
      index += 1;
      continue;
    }

    if (char === "[") {
      quote = "]";
      hasContent = true;
      index += 1;
      continue;
    }

    if (char === ";") {
      if (!isTrigger || triggerDepth === 0) {
        push(index);
        resetTrigger();
      }
      index += 1;
      continue;
    }

    if (!/\s/.test(char)) hasContent = true;
    index += 1;
  }

  finishWord();
  if (hasContent) {
    const trailing = sql.slice(start).trim();
    if (trailing) statements.push(trailing);
  }
  return statements;
}

/**
 * Executes every statement in a script in order. The last statement's result
 * is returned so callers can display it.
 */
export function executeScript(db: DatabaseSync, sql: string): { result: StatementResult; statementCount: number } {
  const statements = splitSqlStatements(sql);
  if (statements.length === 0) throw new Error("No SQL statement to execute");

  let result = executeStatement(db, statements[0] as string);
  for (let index = 1; index < statements.length; index += 1) {
    result = executeStatement(db, statements[index] as string);
  }

  return { result, statementCount: statements.length };
}

export function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}
