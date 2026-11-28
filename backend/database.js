
const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const bcrypt = require("bcryptjs");

const dbPath = path.join(__dirname, "warehouse.db");

const db = new sqlite3.Database(dbPath, (error) => {
    if (error) {
        console.error("Database connection error:", error.message);
    } else {
        console.log("SQLite database connected.");
    }
});

db.ready = new Promise((resolve, reject) => {

    db.serialize(() => {

        // =========================
        // USERS
        // =========================

        db.run(`
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                password TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'admin',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // =========================
        // CATEGORIES
        // =========================

        db.run(`
            CREATE TABLE IF NOT EXISTS categories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                description TEXT DEFAULT '',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // =========================
        // EMPLOYEES
        // =========================

        db.run(`
            CREATE TABLE IF NOT EXISTS employees (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                employee_id TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                department TEXT NOT NULL,
                email TEXT DEFAULT '',
                phone TEXT DEFAULT '',
                designation TEXT DEFAULT '',
                active INTEGER DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // =========================
        // ASSETS
        // =========================

        db.run(`
            CREATE TABLE IF NOT EXISTS assets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                asset_id TEXT NOT NULL UNIQUE,
                category TEXT NOT NULL,
                image_path TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Available',
                assigned_to INTEGER DEFAULT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (assigned_to) REFERENCES employees(id)
            )
        `);

        // =========================
        // ASSIGNMENTS
        // =========================

        db.run(`
            CREATE TABLE IF NOT EXISTS assignments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                asset_id INTEGER NOT NULL,
                employee_id INTEGER NOT NULL,
                assigned_date TEXT NOT NULL,
                expected_return_date TEXT DEFAULT '',
                actual_return_date TEXT DEFAULT '',
                notes TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'Active',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (asset_id) REFERENCES assets(id),
                FOREIGN KEY (employee_id) REFERENCES employees(id)
            )
        `);

        // =========================
        // MAINTENANCE
        // =========================

        db.run(`
            CREATE TABLE IF NOT EXISTS maintenance (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                asset_id INTEGER NOT NULL,
                issue TEXT NOT NULL,
                description TEXT DEFAULT '',
                service_provider TEXT DEFAULT '',
                cost REAL DEFAULT 0,
                start_date TEXT NOT NULL,
                completion_date TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'Pending',
                notes TEXT DEFAULT '',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (asset_id) REFERENCES assets(id)
            )
        `);

        // =========================
        // ACTIVITY LOGS
        // =========================

        db.run(`
            CREATE TABLE IF NOT EXISTS activity_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                action TEXT NOT NULL,
                details TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id)
            )
        `);

        // =========================
        // DATABASE MIGRATIONS
        // =========================

        db.all("PRAGMA table_info(assets)", (error, columns) => {

            if (error) {
                reject(error);
                return;
            }

            const migrations = [
                {
                    name: "status",
                    sql: "ALTER TABLE assets ADD COLUMN status TEXT DEFAULT 'Available'"
                },
                {
                    name: "assigned_to",
                    sql: "ALTER TABLE assets ADD COLUMN assigned_to INTEGER DEFAULT NULL"
                },
                {
                    // IMPORTANT:
                    // SQLite cannot add CURRENT_TIMESTAMP as a
                    // default value when altering an existing table.
                    // Therefore, we add this column without a default.
                    name: "updated_at",
                    sql: "ALTER TABLE assets ADD COLUMN updated_at DATETIME"
                }
            ];

            const remaining = migrations.filter(
                (migration) =>
                    !columns.some(
                        (column) => column.name === migration.name
                    )
            );

            function runMigration() {

                if (remaining.length === 0) {
                    finishMigration();
                    return;
                }

                const migration = remaining.shift();

                console.log("Applying migration:", migration.name);

                db.run(migration.sql, (migrationError) => {

                    if (migrationError) {
                        console.error(
                            "Migration failed:",
                            migration.name,
                            migrationError.message
                        );

                        reject(migrationError);
                        return;
                    }

                    runMigration();
                });
            }

            function finishMigration() {

                // Fill missing timestamps in existing assets.
                db.run(
                    `UPDATE assets
                     SET updated_at = CURRENT_TIMESTAMP
                     WHERE updated_at IS NULL`,
                    (updateError) => {

                        if (updateError) {
                            reject(updateError);
                            return;
                        }

                        // Automatically add a timestamp to newly
                        // inserted assets in older databases.
                        db.run(`
                            CREATE TRIGGER IF NOT EXISTS
                            assets_set_updated_at_after_insert

                            AFTER INSERT ON assets

                            WHEN NEW.updated_at IS NULL

                            BEGIN
                                UPDATE assets
                                SET updated_at = CURRENT_TIMESTAMP
                                WHERE id = NEW.id;
                            END;
                        `, (triggerError) => {

                            if (triggerError) {
                                reject(triggerError);
                                return;
                            }

                            seedDatabase();
                        });
                    }
                );
            }

            runMigration();
        });

        // =========================
        // SEED DATABASE
        // =========================

        function seedDatabase() {

    // =========================
    // ADMIN ACCOUNT
    // =========================

    const adminUsername =
        process.env.ADMIN_USERNAME || "admin";

    db.get(
        "SELECT id FROM users WHERE username = ?",
        [adminUsername],
        (userError, user) => {

            if (userError) {
                reject(userError);
                return;
            }

            // Admin already exists.
            if (user) {
                console.log("Database initialization complete.");
                resolve();
                return;
            }

            const adminPassword =
                process.env.ADMIN_PASSWORD || "Admin123!";

            bcrypt.hash(adminPassword, 10, (hashError, hashedPassword) => {

                if (hashError) {
                    reject(hashError);
                    return;
                }

                db.run(
                    `INSERT INTO users
                     (username, password, role)
                     VALUES (?, ?, ?)`,
                    [
                        adminUsername,
                        hashedPassword,
                        "admin"
                    ],
                    (insertError) => {

                        if (insertError) {
                            reject(insertError);
                            return;
                        }

                        console.log("Default admin user created.");

                        console.log(
                            "Database initialization complete."
                        );

                        resolve();
                    }
                );
            });
        }
    );
}

    });

});

module.exports = db;
