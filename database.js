const mysql = require('mysql2');

// Configure your MySQL connection
const db = mysql.createPool({
    host: 'localhost',
    user: 'root',           // Replace with your MySQL username
    password: '1234',   // Replace with your MySQL password
    database: 'complaint_system',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    multipleStatements: true // Allows us to run the table setup in one query
});

// Setup Database Schema using MySQL syntax
const tableSetupQuery = `
    CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(255) UNIQUE,
        password VARCHAR(255),
        role VARCHAR(50) DEFAULT 'user',
        isOnline TINYINT(1) DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS user_specialties (
        id INT AUTO_INCREMENT PRIMARY KEY,
        userId INT,
        specialty VARCHAR(255),
        FOREIGN KEY(userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS complaints (
        id INT AUTO_INCREMENT PRIMARY KEY,
        userId INT,
        assignedTo INT NULL,
        resolvedBy INT NULL,
        category VARCHAR(255),
        title VARCHAR(255),
        description TEXT,
        status VARCHAR(50) DEFAULT 'Pending',
        resolution_notes TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        resolvedAt DATETIME NULL,
        FOREIGN KEY(userId) REFERENCES users(id),
        FOREIGN KEY(assignedTo) REFERENCES users(id),
        FOREIGN KEY(resolvedBy) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS system_settings (
        setting_key VARCHAR(255) PRIMARY KEY,
        setting_value VARCHAR(255)
    );

    INSERT IGNORE INTO system_settings (setting_key, setting_value) VALUES ('auto_assign', 'true');
`;

db.query(tableSetupQuery, (err) => {
    if (err) {
        console.error("Error setting up MySQL tables:", err.message);
    } else {
        console.log("MySQL Database & Tables verified!");
    }
});

module.exports = db;