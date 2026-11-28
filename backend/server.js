const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
require("dotenv").config();

const db = require("./database");

const {
    authenticateToken,
    requireAdmin
} = require("./middleware/auth");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// =============================
// UPLOAD CONFIGURATION
// =============================

const uploadFolder = path.join(__dirname, "uploads");

if (!fs.existsSync(uploadFolder)) {
    fs.mkdirSync(uploadFolder, { recursive: true });
}

app.use("/uploads", express.static(uploadFolder));

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadFolder);
    },

    filename: (req, file, cb) => {
        const uniqueName =
            Date.now() +
            "-" +
            Math.round(Math.random() * 1e9) +
            path.extname(file.originalname).toLowerCase();

        cb(null, uniqueName);
    }
});

const upload = multer({
    storage,

    limits: {
        fileSize: 5 * 1024 * 1024
    },

    fileFilter: (req, file, cb) => {

        const allowed = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif"
        ];

        if (allowed.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Invalid image type."));
        }
    }
});

// =============================
// HELPERS
// =============================

const allowedStatuses = [
    "Available",
    "Assigned",
    "Under Maintenance",
    "Retired"
];

const allowedMaintenanceStatuses = [
    "Pending",
    "In Progress",
    "Completed"
];

const deletePhoto = (imagePath) => {

    if (!imagePath) return;

    const filename = path.basename(imagePath);
    const fullPath = path.join(uploadFolder, filename);

    if (fs.existsSync(fullPath)) {
        fs.unlink(fullPath, (error) => {
            if (error) console.error(error.message);
        });
    }
};

function logActivity(userId, action, details) {

    db.run(
        `INSERT INTO activity_logs
         (user_id, action, details)
         VALUES (?, ?, ?)`,
        [userId || null, action, details],
        (error) => {
            if (error) {
                console.error("Activity log error:", error.message);
            }
        }
    );
}

function assetResponse(asset) {
    return {
        ...asset,
        image_url: asset.image_path
    };
}

// Validate maintenance cost
function validateCost(cost) {

    // Empty or missing cost is treated as zero.
    if (
        cost === undefined ||
        cost === null ||
        cost === ""
    ) {
        return {
            valid: true,
            value: 0
        };
    }

    const numericCost = Number(cost);

    if (
        !Number.isFinite(numericCost) ||
        numericCost < 0
    ) {
        return {
            valid: false,
            value: null
        };
    }

    return {
        valid: true,
        value: numericCost
    };
}

// =============================
// PUBLIC ROUTES
// =============================

app.get("/", (req, res) => {
    res.json({
        message: "Warehouse Asset Management API"
    });
});

// LOGIN
app.post("/api/auth/login", (req, res) => {

    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({
            message: "Username and password are required."
        });
    }

    db.get(
        "SELECT * FROM users WHERE username = ?",
        [username],
        async (error, user) => {

            if (error) {
                return res.status(500).json({
                    message: "Login failed."
                });
            }

            if (!user) {
                return res.status(401).json({
                    message: "Invalid username or password."
                });
            }

            const valid = await bcrypt.compare(
                password,
                user.password
            );

            if (!valid) {
                return res.status(401).json({
                    message: "Invalid username or password."
                });
            }

            const token = jwt.sign(
                {
                    id: user.id,
                    username: user.username,
                    role: user.role
                },
                process.env.JWT_SECRET,
                { expiresIn: "8h" }
            );

            res.json({
                message: "Login successful.",
                token,
                user: {
                    id: user.id,
                    username: user.username,
                    role: user.role
                }
            });
        }
    );
});

// =============================
// PROTECTED ROUTES
// =============================

app.use("/api", authenticateToken);
// =============================
// RESET SYSTEM (ADMIN ONLY)
// =============================

app.post("/api/system/reset", requireAdmin, (req, res) => {

    const { confirmation } = req.body;

    if (confirmation !== "RESET SYSTEM") {
        return res.status(400).json({
            message: "Confirmation text is incorrect."
        });
    }

    // Collect existing photos before deleting database records.
    db.all(
        "SELECT image_path FROM assets",
        [],
        (photoError, assets) => {

            if (photoError) {
                return res.status(500).json({
                    message: "Could not prepare system reset."
                });
            }

            // Begin transaction.
            db.run("BEGIN TRANSACTION", (beginError) => {

                if (beginError) {
                    return res.status(500).json({
                        message: "Could not begin reset transaction."
                    });
                }

                const tablesToClear = [
                    "maintenance",
                    "assignments",
                    "assets",
                    "employees",
                    "categories",
                    "activity_logs"
                ];

                function deleteNext(index) {

                    if (index >= tablesToClear.length) {

                        // Reset IDs for cleared tables.
                        db.run(
                            `DELETE FROM sqlite_sequence
                             WHERE name IN (
                                'maintenance',
                                'assignments',
                                'assets',
                                'employees',
                                'categories',
                                'activity_logs'
                             )`,
                            (sequenceError) => {

                                if (sequenceError) {
                                    rollback(sequenceError);
                                    return;
                                }

                                // Commit the reset.
                                db.run("COMMIT", (commitError) => {

                                    if (commitError) {
                                        rollback(commitError);
                                        return;
                                    }

                                    // Delete uploaded photos after database reset.
                                    fs.readdir(
                                        uploadFolder,
                                        (folderError, files) => {

                                            if (folderError) {
                                                console.error(
                                                    "Upload folder cleanup error:",
                                                    folderError.message
                                                );
                                            } else {

                                                files.forEach((filename) => {

                                                    const fullPath = path.join(
                                                        uploadFolder,
                                                        filename
                                                    );

                                                    fs.stat(
                                                        fullPath,
                                                        (statError, stats) => {

                                                            if (
                                                                !statError &&
                                                                stats.isFile()
                                                            ) {
                                                                fs.unlink(
                                                                    fullPath,
                                                                    (unlinkError) => {
                                                                        if (unlinkError) {
                                                                            console.error(
                                                                                "Photo deletion error:",
                                                                                unlinkError.message
                                                                            );
                                                                        }
                                                                    }
                                                                );
                                                            }
                                                        }
                                                    );
                                                });
                                            }

                                            res.json({
                                                message:
                                                    "System successfully reset. All organization records and uploaded photos have been cleared. User accounts have been preserved."
                                            });
                                        }
                                    );
                                });
                            }
                        );

                        return;
                    }

                    const table = tablesToClear[index];

                    db.run(
                        `DELETE FROM ${table}`,
                        (deleteError) => {

                            if (deleteError) {
                                rollback(deleteError);
                                return;
                            }

                            deleteNext(index + 1);
                        }
                    );
                }

                function rollback(error) {

                    console.error(
                        "System reset failed:",
                        error.message
                    );

                    db.run("ROLLBACK", () => {

                        res.status(500).json({
                            message:
                                "System reset failed. Database changes were rolled back."
                        });
                    });
                }

                deleteNext(0);
            });
        }
    );
});

// =============================
// DASHBOARD
// =============================

app.get("/api/dashboard", (req, res) => {

    const sql = `
        SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN status = 'Available' THEN 1 ELSE 0 END) AS available,
            SUM(CASE WHEN status = 'Assigned' THEN 1 ELSE 0 END) AS assigned,
            SUM(CASE WHEN status = 'Under Maintenance' THEN 1 ELSE 0 END) AS maintenance,
            SUM(CASE WHEN status = 'Retired' THEN 1 ELSE 0 END) AS retired
        FROM assets
    `;

    db.get(sql, [], (error, stats) => {

        if (error) {
            return res.status(500).json({
                message: "Dashboard error."
            });
        }

        db.get(
            "SELECT COUNT(*) AS total FROM employees WHERE active = 1",
            [],
            (employeeError, employeeStats) => {

                db.get(
                    "SELECT COUNT(*) AS total FROM assignments WHERE status = 'Active'",
                    [],
                    (assignmentError, assignmentStats) => {

                        db.get(
                            "SELECT COUNT(*) AS total FROM maintenance WHERE status != 'Completed'",
                            [],
                            (maintenanceError, maintenanceStats) => {

                                res.json({
                                    assets: stats,
                                    employees: employeeStats?.total || 0,
                                    activeAssignments: assignmentStats?.total || 0,
                                    activeMaintenance: maintenanceStats?.total || 0
                                });
                            }
                        );
                    }
                );
            }
        );
    });
});

// =============================
// CATEGORIES
// =============================

app.get("/api/categories", (req, res) => {

    db.all(
        "SELECT * FROM categories ORDER BY name",
        [],
        (error, rows) => {

            if (error) {
                return res.status(500).json({
                    message: "Failed to load categories."
                });
            }

            res.json(rows);
        }
    );
});

app.post("/api/categories", requireAdmin, (req, res) => {

    const { name, description } = req.body;

    if (!name || !name.trim()) {
        return res.status(400).json({
            message: "Category name is required."
        });
    }

    db.run(
        `INSERT INTO categories (name, description)
         VALUES (?, ?)`,
        [name.trim(), description || ""],
        function (error) {

            if (error) {
                return res.status(409).json({
                    message: "Category already exists."
                });
            }

            logActivity(
                req.user.id,
                "Category Added",
                name
            );

            res.status(201).json({
                id: this.lastID,
                name: name.trim(),
                description: description || ""
            });
        }
    );
});

app.put("/api/categories/:id", requireAdmin, (req, res) => {

    const { name, description } = req.body;

    if (!name || !name.trim()) {
        return res.status(400).json({
            message: "Category name is required."
        });
    }

    db.run(
        `UPDATE categories SET name = ?, description = ?
         WHERE id = ?`,
        [name.trim(), description || "", req.params.id],
        function (error) {

            if (error) {
                return res.status(409).json({
                    message: "Category name already exists."
                });
            }

            if (!this.changes) {
                return res.status(404).json({
                    message: "Category not found."
                });
            }

            res.json({
                message: "Category updated."
            });
        }
    );
});

app.delete("/api/categories/:id", requireAdmin, (req, res) => {

    db.get(
        "SELECT name FROM categories WHERE id = ?",
        [req.params.id],
        (error, category) => {

            if (error) {
                return res.status(500).json({
                    message: "Category lookup failed."
                });
            }

            if (!category) {
                return res.status(404).json({
                    message: "Category not found."
                });
            }

            db.get(
                "SELECT COUNT(*) AS total FROM assets WHERE category = ?",
                [category.name],
                (countError, result) => {

                    if (countError) {
                        return res.status(500).json({
                            message: "Failed to check category usage."
                        });
                    }

                    if (result.total > 0) {
                        return res.status(400).json({
                            message: "Category is currently being used by assets."
                        });
                    }

                    db.run(
                        "DELETE FROM categories WHERE id = ?",
                        [req.params.id],
                        (deleteError) => {

                            if (deleteError) {
                                return res.status(500).json({
                                    message: "Category deletion failed."
                                });
                            }

                            res.json({
                                message: "Category deleted."
                            });
                        }
                    );
                }
            );
        }
    );
});

// =============================
// ASSETS
// =============================

app.get("/api/assets", (req, res) => {

    db.all(
        `SELECT assets.*, employees.name AS employee_name
         FROM assets
         LEFT JOIN employees ON assets.assigned_to = employees.id
         ORDER BY assets.id DESC`,
        [],
        (error, rows) => {

            if (error) {
                return res.status(500).json({
                    message: "Failed to load assets."
                });
            }

            res.json(rows.map(assetResponse));
        }
    );
});

app.get("/api/assets/:id", (req, res) => {

    db.get(
        "SELECT * FROM assets WHERE id = ?",
        [req.params.id],
        (error, asset) => {

            if (error) {
                return res.status(500).json({
                    message: "Failed to load asset."
                });
            }

            if (!asset) {
                return res.status(404).json({
                    message: "Asset not found."
                });
            }

            res.json(assetResponse(asset));
        }
    );
});

// ADD ASSET
app.post(
    "/api/assets",
    upload.single("photo"),
    (req, res) => {

        const assetId = req.body.asset_id?.trim();
        const category = req.body.category?.trim();
        const status = req.body.status || "Available";

        if (!req.file) {
            return res.status(400).json({
                message: "Photograph is required."
            });
        }

        if (!assetId || !category) {
            deletePhoto("/uploads/" + req.file.filename);

            return res.status(400).json({
                message: "Asset ID and category are required."
            });
        }

        if (!allowedStatuses.includes(status)) {
            deletePhoto("/uploads/" + req.file.filename);

            return res.status(400).json({
                message: "Invalid status."
            });
        }

        const imagePath = "/uploads/" + req.file.filename;

        db.run(
            `INSERT INTO assets
             (asset_id, category, image_path, status)
             VALUES (?, ?, ?, ?)`,
            [assetId, category, imagePath, status],
            function (error) {

                if (error) {
                    deletePhoto(imagePath);

                    return res.status(409).json({
                        message: "Asset ID already exists."
                    });
                }

                logActivity(
                    req.user.id,
                    "Asset Added",
                    assetId
                );

                res.status(201).json({
                    message: "Asset added successfully.",
                    id: this.lastID
                });
            }
        );
    }
);

// EDIT ASSET
app.put("/api/assets/:id", (req, res) => {

    const { asset_id, category, status } = req.body;

    if (!asset_id || !category) {
        return res.status(400).json({
            message: "Asset ID and category are required."
        });
    }

    if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
            message: "Invalid status."
        });
    }

    db.run(
        `UPDATE assets
         SET asset_id = ?,
             category = ?,
             status = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [asset_id.trim(), category, status, req.params.id],
        function (error) {

            if (error) {
                return res.status(409).json({
                    message: "Asset ID already exists."
                });
            }

            if (!this.changes) {
                return res.status(404).json({
                    message: "Asset not found."
                });
            }

            logActivity(
                req.user.id,
                "Asset Updated",
                asset_id
            );

            res.json({
                message: "Asset updated successfully."
            });
        }
    );
});

// DELETE ASSET (ADMIN ONLY)
app.delete("/api/assets/:id", requireAdmin, (req, res) => {

    db.get(
        "SELECT * FROM assets WHERE id = ?",
        [req.params.id],
        (error, asset) => {

            if (error) {
                return res.status(500).json({
                    message: "Asset lookup failed."
                });
            }

            if (!asset) {
                return res.status(404).json({
                    message: "Asset not found."
                });
            }

            // Block deletion if asset has an active assignment.
            db.get(
                `SELECT id FROM assignments
                 WHERE asset_id = ? AND status = 'Active'
                 LIMIT 1`,
                [asset.id],
                (assignmentError, assignment) => {

                    if (assignmentError) {
                        return res.status(500).json({
                            message: "Failed to check asset assignments."
                        });
                    }

                    if (assignment) {
                        return res.status(400).json({
                            message: "Cannot delete this asset because it is currently assigned to an employee. Return the asset first."
                        });
                    }

                    // Also block deletion if maintenance is active.
                    db.get(
                        `SELECT id FROM maintenance
                         WHERE asset_id = ?
                         AND status IN ('Pending', 'In Progress')
                         LIMIT 1`,
                        [asset.id],
                        (maintenanceError, maintenanceRecord) => {

                            if (maintenanceError) {
                                return res.status(500).json({
                                    message: "Failed to check maintenance records."
                                });
                            }

                            if (maintenanceRecord) {
                                return res.status(400).json({
                                    message: "Cannot delete this asset while it is under maintenance. Complete the maintenance first."
                                });
                            }

                            db.run(
                                "DELETE FROM assets WHERE id = ?",
                                [asset.id],
                                function (deleteError) {

                                    if (deleteError) {
                                        return res.status(500).json({
                                            message: "Delete failed. This asset may have related records."
                                        });
                                    }

                                    deletePhoto(asset.image_path);

                                    logActivity(
                                        req.user.id,
                                        "Asset Deleted",
                                        asset.asset_id
                                    );

                                    res.json({
                                        message: "Asset deleted successfully."
                                    });
                                }
                            );
                        }
                    );
                }
            );
        }
    );
});

// =============================
// EMPLOYEES
// =============================

app.get("/api/employees", (req, res) => {

    db.all(
        `SELECT * FROM employees
         ORDER BY name`,
        [],
        (error, rows) => {
            if (error) {
                return res.status(500).json({
                    message: "Failed to load employees."
                });
            }

            res.json(rows);
        }
    );
});

app.post("/api/employees", (req, res) => {

    const {
        employee_id,
        name,
        department,
        email,
        phone,
        designation
    } = req.body;

    if (!employee_id || !name || !department) {
        return res.status(400).json({
            message: "Employee ID, name and department are required."
        });
    }

    db.run(
        `INSERT INTO employees
         (employee_id, name, department, email, phone, designation)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
            employee_id.trim(),
            name.trim(),
            department.trim(),
            email || "",
            phone || "",
            designation || ""
        ],
        function (error) {

            if (error) {
                return res.status(409).json({
                    message: "Employee ID already exists."
                });
            }

            logActivity(
                req.user.id,
                "Employee Added",
                name
            );

            res.status(201).json({
                message: "Employee added successfully.",
                id: this.lastID
            });
        }
    );
});

app.put("/api/employees/:id", (req, res) => {

    const {
        employee_id,
        name,
        department,
        email,
        phone,
        designation,
        active
    } = req.body;

    if (!employee_id || !name || !department) {
        return res.status(400).json({
            message: "Required employee fields are missing."
        });
    }

    db.run(
        `UPDATE employees
         SET employee_id = ?,
             name = ?,
             department = ?,
             email = ?,
             phone = ?,
             designation = ?,
             active = ?
         WHERE id = ?`,
        [
            employee_id,
            name,
            department,
            email || "",
            phone || "",
            designation || "",
            active === undefined ? 1 : active,
            req.params.id
        ],
        function (error) {

            if (error) {
                return res.status(409).json({
                    message: "Employee ID already exists."
                });
            }

            if (!this.changes) {
                return res.status(404).json({
                    message: "Employee not found."
                });
            }

            res.json({
                message: "Employee updated successfully."
            });
        }
    );
});

app.delete("/api/employees/:id", requireAdmin, (req, res) => {

    db.get(
        `SELECT COUNT(*) AS total
         FROM assignments
         WHERE employee_id = ? AND status = 'Active'`,
        [req.params.id],
        (error, result) => {

            if (error) {
                return res.status(500).json({
                    message: "Failed to check employee assignments."
                });
            }

            if (result.total > 0) {
                return res.status(400).json({
                    message: "Employee has active asset assignments."
                });
            }

            db.run(
                `UPDATE employees SET active = 0 WHERE id = ?`,
                [req.params.id],
                function (updateError) {

                    if (updateError) {
                        return res.status(500).json({
                            message: "Employee deactivation failed."
                        });
                    }

                    if (!this.changes) {
                        return res.status(404).json({
                            message: "Employee not found."
                        });
                    }

                    res.json({
                        message: "Employee deactivated."
                    });
                }
            );
        }
    );
});

// =============================
// ASSIGNMENTS
// =============================

app.get("/api/assignments", (req, res) => {

    db.all(
        `SELECT assignments.*,
                assets.asset_id AS asset_code,
                assets.category,
                employees.name AS employee_name,
                employees.employee_id AS employee_code,
                employees.department
         FROM assignments
         JOIN assets ON assignments.asset_id = assets.id
         JOIN employees ON assignments.employee_id = employees.id
         ORDER BY assignments.id DESC`,
        [],
        (error, rows) => {

            if (error) {
                return res.status(500).json({
                    message: "Failed to load assignments."
                });
            }

            res.json(rows);
        }
    );
});

// Assign asset
app.post("/api/assignments", (req, res) => {

    const {
        asset_id,
        employee_id,
        assigned_date,
        expected_return_date,
        notes
    } = req.body;

    if (!asset_id || !employee_id || !assigned_date) {
        return res.status(400).json({
            message: "Asset, employee and assignment date are required."
        });
    }

    db.get(
        "SELECT * FROM assets WHERE id = ?",
        [asset_id],
        (error, asset) => {

            if (error) {
                return res.status(500).json({
                    message: "Asset lookup failed."
                });
            }

            if (!asset) {
                return res.status(404).json({
                    message: "Asset not found."
                });
            }

            if (asset.status !== "Available") {
                return res.status(400).json({
                    message: "Only available assets can be assigned."
                });
            }

            db.get(
                "SELECT * FROM employees WHERE id = ? AND active = 1",
                [employee_id],
                (employeeError, employee) => {

                    if (employeeError) {
                        return res.status(500).json({
                            message: "Employee lookup failed."
                        });
                    }

                    if (!employee) {
                        return res.status(404).json({
                            message: "Active employee not found."
                        });
                    }

                    db.run(
                        `INSERT INTO assignments
                         (asset_id, employee_id, assigned_date,
                          expected_return_date, notes, status)
                         VALUES (?, ?, ?, ?, ?, 'Active')`,
                        [
                            asset_id,
                            employee_id,
                            assigned_date,
                            expected_return_date || "",
                            notes || ""
                        ],
                        function (insertError) {

                            if (insertError) {
                                return res.status(500).json({
                                    message: "Assignment failed."
                                });
                            }

                            const assignmentId = this.lastID;

                            db.run(
                                `UPDATE assets
                                 SET status = 'Assigned',
                                     assigned_to = ?
                                 WHERE id = ?`,
                                [employee_id, asset_id],
                                (assetUpdateError) => {

                                    if (assetUpdateError) {
                                        return res.status(500).json({
                                            message: "Assignment created but asset status update failed."
                                        });
                                    }

                                    logActivity(
                                        req.user.id,
                                        "Asset Assigned",
                                        `${asset.asset_id} assigned to ${employee.name}`
                                    );

                                    res.status(201).json({
                                        message: "Asset assigned successfully.",
                                        assignmentId
                                    });
                                }
                            );
                        }
                    );
                }
            );
        }
    );
});

// Return asset
app.put("/api/assignments/:id/return", (req, res) => {

    const { actual_return_date, notes } = req.body;

    db.get(
        `SELECT * FROM assignments
         WHERE id = ? AND status = 'Active'`,
        [req.params.id],
        (error, assignment) => {

            if (error) {
                return res.status(500).json({
                    message: "Assignment lookup failed."
                });
            }

            if (!assignment) {
                return res.status(404).json({
                    message: "Active assignment not found."
                });
            }

            const returnDate =
                actual_return_date ||
                new Date().toISOString().slice(0, 10);

            db.run(
                `UPDATE assignments
                 SET status = 'Returned',
                     actual_return_date = ?,
                     notes = COALESCE(notes, '') || ?
                 WHERE id = ? AND status = 'Active'`,
                [
                    returnDate,
                    notes ? "\nReturn note: " + notes : "",
                    assignment.id
                ],
                function (updateError) {

                    if (updateError) {
                        return res.status(500).json({
                            message: "Failed to return asset."
                        });
                    }

                    if (!this.changes) {
                        return res.status(400).json({
                            message: "This assignment has already been returned."
                        });
                    }

                    db.run(
                        `UPDATE assets
                         SET status = 'Available',
                             assigned_to = NULL
                         WHERE id = ?`,
                        [assignment.asset_id],
                        (assetUpdateError) => {

                            if (assetUpdateError) {
                                return res.status(500).json({
                                    message: "Return recorded but asset status update failed."
                                });
                            }

                            logActivity(
                                req.user.id,
                                "Asset Returned",
                                `Assignment #${assignment.id}`
                            );

                            res.json({
                                message: "Asset returned successfully."
                            });
                        }
                    );
                }
            );
        }
    );
});

// =============================
// MAINTENANCE
// =============================

app.get("/api/maintenance", (req, res) => {

    db.all(
        `SELECT maintenance.*,
                assets.asset_id AS asset_code,
                assets.category
         FROM maintenance
         JOIN assets ON maintenance.asset_id = assets.id
         ORDER BY maintenance.id DESC`,
        [],
        (error, rows) => {

            if (error) {
                return res.status(500).json({
                    message: "Failed to load maintenance records."
                });
            }

            res.json(rows);
        }
    );
});

// ADD MAINTENANCE RECORD
app.post("/api/maintenance", (req, res) => {

    const {
        asset_id,
        issue,
        description,
        service_provider,
        cost,
        start_date,
        notes
    } = req.body;

    if (!asset_id || !issue || !start_date) {
        return res.status(400).json({
            message: "Asset, issue and start date are required."
        });
    }

    // Validate cost before saving anything.
    const costValidation = validateCost(cost);

    if (!costValidation.valid) {
        return res.status(400).json({
            message: "Maintenance cost cannot be negative and must be a valid number."
        });
    }

    db.get(
        "SELECT * FROM assets WHERE id = ?",
        [asset_id],
        (error, asset) => {

            if (error) {
                return res.status(500).json({
                    message: "Asset lookup failed."
                });
            }

            if (!asset) {
                return res.status(404).json({
                    message: "Asset not found."
                });
            }

            if (asset.status === "Assigned") {
                return res.status(400).json({
                    message: "Return the asset before starting maintenance."
                });
            }

            if (asset.status === "Retired") {
                return res.status(400).json({
                    message: "Retired assets cannot be sent for maintenance."
                });
            }

            db.run(
                `INSERT INTO maintenance
                 (asset_id, issue, description, service_provider,
                  cost, start_date, notes, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')`,
                [
                    asset_id,
                    issue,
                    description || "",
                    service_provider || "",
                    costValidation.value,
                    start_date,
                    notes || ""
                ],
                function (insertError) {

                    if (insertError) {
                        return res.status(500).json({
                            message: "Maintenance record creation failed."
                        });
                    }

                    db.run(
                        `UPDATE assets SET status = 'Under Maintenance'
                         WHERE id = ?`,
                        [asset_id]
                    );

                    logActivity(
                        req.user.id,
                        "Maintenance Started",
                        asset.asset_id
                    );

                    res.status(201).json({
                        message: "Maintenance record created.",
                        id: this.lastID
                    });
                }
            );
        }
    );
});

// UPDATE MAINTENANCE RECORD
app.put("/api/maintenance/:id", (req, res) => {

    const {
        status,
        cost,
        completion_date,
        notes
    } = req.body;

    if (!allowedMaintenanceStatuses.includes(status)) {
        return res.status(400).json({
            message: "Invalid maintenance status."
        });
    }

    // Validate cost before updating.
    const costValidation = validateCost(cost);

    if (!costValidation.valid) {
        return res.status(400).json({
            message: "Maintenance cost cannot be negative and must be a valid number."
        });
    }

    db.get(
        "SELECT * FROM maintenance WHERE id = ?",
        [req.params.id],
        (error, record) => {

            if (error) {
                return res.status(500).json({
                    message: "Maintenance lookup failed."
                });
            }

            if (!record) {
                return res.status(404).json({
                    message: "Maintenance record not found."
                });
            }

            db.run(
                `UPDATE maintenance
                 SET status = ?,
                     cost = ?,
                     completion_date = ?,
                     notes = ?
                 WHERE id = ?`,
                [
                    status,
                    costValidation.value,
                    completion_date || "",
                    notes || "",
                    record.id
                ],
                function (updateError) {

                    if (updateError) {
                        return res.status(500).json({
                            message: "Maintenance update failed."
                        });
                    }

                    if (status === "Completed") {

                        db.run(
                            `UPDATE assets
                             SET status = 'Available'
                             WHERE id = ? AND status = 'Under Maintenance'`,
                            [record.asset_id]
                        );

                    } else {

                        db.run(
                            `UPDATE assets
                             SET status = 'Under Maintenance'
                             WHERE id = ?`,
                            [record.asset_id]
                        );
                    }

                    logActivity(
                        req.user.id,
                        "Maintenance Updated",
                        `Record #${record.id}: ${status}`
                    );

                    res.json({
                        message: "Maintenance updated successfully."
                    });
                }
            );
        }
    );
});

// =============================
// REPORTS
// =============================

app.get("/api/reports/assets", (req, res) => {

    db.all(
        `SELECT assets.*,
                employees.name AS employee_name,
                employees.department
         FROM assets
         LEFT JOIN employees ON assets.assigned_to = employees.id
         ORDER BY assets.asset_id`,
        [],
        (error, rows) => {

            if (error) {
                return res.status(500).json({
                    message: "Report generation failed."
                });
            }

            res.json(rows);
        }
    );
});

app.get("/api/reports/assignments", (req, res) => {

    db.all(
        `SELECT assignments.*,
                assets.asset_id AS asset_code,
                employees.name AS employee_name,
                employees.department
         FROM assignments
         JOIN assets ON assignments.asset_id = assets.id
         JOIN employees ON assignments.employee_id = employees.id
         ORDER BY assignments.assigned_date DESC`,
        [],
        (error, rows) => {

            if (error) {
                return res.status(500).json({
                    message: "Assignment report failed."
                });
            }

            res.json(rows || []);
        }
    );
});

app.get("/api/reports/maintenance", (req, res) => {

    db.all(
        `SELECT maintenance.*,
                assets.asset_id AS asset_code
         FROM maintenance
         JOIN assets ON maintenance.asset_id = assets.id
         ORDER BY maintenance.start_date DESC`,
        [],
        (error, rows) => {

            if (error) {
                return res.status(500).json({
                    message: "Maintenance report failed."
                });
            }

            res.json(rows || []);
        }
    );
});

// =============================
// ACTIVITY LOGS
// =============================

app.get("/api/logs", requireAdmin, (req, res) => {

    db.all(
        `SELECT activity_logs.*,
                users.username
         FROM activity_logs
         LEFT JOIN users ON activity_logs.user_id = users.id
         ORDER BY activity_logs.id DESC
         LIMIT 500`,
        [],
        (error, rows) => {

            if (error) {
                return res.status(500).json({
                    message: "Failed to load activity logs."
                });
            }

            res.json(rows);
        }
    );
});

// =============================
// USERS
// =============================

app.get("/api/users", requireAdmin, (req, res) => {

    db.all(
        `SELECT id, username, role, created_at
         FROM users ORDER BY id`,
        [],
        (error, rows) => {

            if (error) {
                return res.status(500).json({
                    message: "Failed to load users."
                });
            }

            res.json(rows || []);
        }
    );
});

app.post("/api/users", requireAdmin, async (req, res) => {

    const { username, password, role } = req.body;

    if (!username || !password || !role) {
        return res.status(400).json({
            message: "Username, password and role are required."
        });
    }

    if (!["admin", "manager", "viewer"].includes(role)) {
        return res.status(400).json({
            message: "Invalid role."
        });
    }

    try {

        const hashed = await bcrypt.hash(password, 10);

        db.run(
            `INSERT INTO users (username, password, role)
             VALUES (?, ?, ?)`,
            [username, hashed, role],
            function (error) {

                if (error) {
                    return res.status(409).json({
                        message: "Username already exists."
                    });
                }

                res.status(201).json({
                    message: "User created.",
                    id: this.lastID
                });
            }
        );

    } catch (error) {
        res.status(500).json({
            message: "User creation failed."
        });
    }
});

// =============================
// DELETE USER (ADMIN ONLY)
// =============================

app.delete("/api/users/:id", requireAdmin, (req, res) => {

    const targetId = Number(req.params.id);

    if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({
            message: "Invalid user ID."
        });
    }

    // Prevent deleting the currently logged-in user.
    if (targetId === Number(req.user.id)) {
        return res.status(400).json({
            message: "You cannot delete the account you are currently logged in with."
        });
    }

    db.get(
        "SELECT id, username, role FROM users WHERE id = ?",
        [targetId],
        (lookupError, targetUser) => {

            if (lookupError) {
                return res.status(500).json({
                    message: "Could not find user."
                });
            }

            if (!targetUser) {
                return res.status(404).json({
                    message: "User not found."
                });
            }

            // Prevent deleting the last administrator.
            if (targetUser.role === "admin") {

                db.get(
                    "SELECT COUNT(*) AS count FROM users WHERE role = 'admin'",
                    [],
                    (countError, result) => {

                        if (countError) {
                            return res.status(500).json({
                                message: "Could not verify administrators."
                            });
                        }

                        if (result.count <= 1) {
                            return res.status(400).json({
                                message: "The last administrator account cannot be deleted."
                            });
                        }

                        deleteUserRecord();
                    }
                );

            } else {
                deleteUserRecord();
            }

            function deleteUserRecord() {

                // Preserve activity logs by detaching the deleted user's ID.
                db.run(
                    "UPDATE activity_logs SET user_id = NULL WHERE user_id = ?",
                    [targetId],
                    (logsError) => {

                        if (logsError) {
                            return res.status(500).json({
                                message: "Could not preserve activity logs."
                            });
                        }

                        db.run(
                            "DELETE FROM users WHERE id = ?",
                            [targetId],
                            function (deleteError) {

                                if (deleteError) {
                                    return res.status(500).json({
                                        message: "User deletion failed."
                                    });
                                }

                                if (!this.changes) {
                                    return res.status(404).json({
                                        message: "User not found."
                                    });
                                }

                                logActivity(
                                    req.user.id,
                                    "User Deleted",
                                    `Deleted user: ${targetUser.username} (${targetUser.role})`
                                );

                                res.json({
                                    message: "User deleted successfully."
                                });
                            }
                        );
                    }
                );
            }
        }
    );
});

// =============================
// CSV EXPORT
// =============================

app.get("/api/reports/export/assets", (req, res) => {

    db.all(
        `SELECT asset_id, category, status, created_at
         FROM assets ORDER BY asset_id`,
        [],
        (error, rows) => {

            if (error) {
                return res.status(500).json({
                    message: "Export failed."
                });
            }

            const headers = [
                "Asset ID",
                "Category",
                "Status",
                "Created Date"
            ];

            const csvRows = rows.map((row) =>
                [
                    row.asset_id,
                    row.category,
                    row.status,
                    row.created_at
                ]
                    .map((value) =>
                        `"${String(value || "").replace(/"/g, '""')}"`
                    )
                    .join(",")
            );

            const csv = [
                headers.join(","),
                ...csvRows
            ].join("\n");

            res.header(
                "Content-Type",
                "text/csv"
            );

            res.attachment("assets-report.csv");

            res.send(csv);
        }
    );
});

// =============================
// ERROR HANDLING
// =============================

app.use((error, req, res, next) => {

    if (error instanceof multer.MulterError) {

        if (error.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({
                message: "Image size must be less than 5 MB."
            });
        }
    }

    res.status(400).json({
        message: error.message || "Something went wrong."
    });
});

// =============================
// START SERVER
// =============================

db.ready
    .then(() => {

        app.listen(PORT, () => {
            console.log("----------------------------------");
            console.log("Warehouse Asset Management System");
            console.log(`Backend running on port ${PORT}`);
            console.log("Database ready.");
            console.log("----------------------------------");
        });

    })
    .catch((error) => {
        console.error("Database initialization failed:", error);
    });