import Database from "better-sqlite3";
const db = new Database(":memory:");
console.log("Database opened successfully");
db.exec("CREATE TABLE test (id INTEGER)");
console.log("Table created successfully");
db.prepare("INSERT INTO test (id) VALUES (?)").run(1);
console.log("Data inserted successfully");
const row = db.prepare("SELECT * FROM test").get();
console.log("Data fetched successfully:", row);
