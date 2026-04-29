const fs = require('fs');

const apiCode = `const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../database');
const { authenticate, authorizeAdmin, SECRET_KEY } = require('../middleware/auth');

const router = express.Router();

/**
 * @swagger
 * /api/register:
 * post:
 * summary: Register a new user
 * tags: [Auth]
 * requestBody:
 * required: true
 * content:
 * application/json:
 * schema:
 * type: object
 * properties:
 * username: { type: string }
 * password: { type: string }
 * role: { type: string, example: "user" }
 * responses:
 * 201:
 * description: User registered successfully
 */
router.post('/register', async (req, res, next) => {
    try {
        const { username, password, role } = req.body;
        const hashedPassword = await bcrypt.hash(password, 10);
        const userRole = role === 'admin' ? 'admin' : 'user';

        db.run(\`INSERT INTO users (username, password, role) VALUES (?, ?, ?)\`, 
            [username, hashedPassword, userRole], 
            function(err) {
                if (err) return next(new Error("Username already exists"));
                res.status(201).json({ message: "User registered successfully", userId: this.lastID });
            });
    } catch (err) { next(err); }
});

/**
 * @swagger
 * /api/login:
 * post:
 * summary: Login to get JWT
 * tags: [Auth]
 * requestBody:
 * required: true
 * content:
 * application/json:
 * schema:
 * type: object
 * properties:
 * username: { type: string }
 * password: { type: string }
 * responses:
 * 200:
 * description: Successful login
 */
router.post('/login', (req, res, next) => {
    const { username, password } = req.body;
    db.get(\`SELECT * FROM users WHERE username = ?\`, [username], async (err, user) => {
        if (err) return next(err);
        if (!user) return res.status(404).json({ error: "User not found" });

        const validPass = await bcrypt.compare(password, user.password);
        if (!validPass) return res.status(401).json({ error: "Invalid password" });

        const token = jwt.sign({ id: user.id, role: user.role }, SECRET_KEY, { expiresIn: '1h' });
        res.json({ token, role: user.role });
    });
});

/**
 * @swagger
 * /api/complaints:
 * post:
 * summary: Create a new complaint (User/Admin)
 * tags: [Complaints]
 * security:
 * - bearerAuth: []
 * requestBody:
 * required: true
 * content:
 * application/json:
 * schema:
 * type: object
 * properties:
 * title: { type: string }
 * description: { type: string }
 * responses:
 * 201:
 * description: Complaint filed successfully
 */
router.post('/complaints', authenticate, (req, res, next) => {
    const { title, description } = req.body;
    db.run(\`INSERT INTO complaints (userId, title, description) VALUES (?, ?, ?)\`,
        [req.user.id, title, description],
        function(err) {
            if (err) return next(err);
            res.status(201).json({ message: "Complaint filed", complaintId: this.lastID });
        });
});

/**
 * @swagger
 * /api/complaints:
 * get:
 * summary: View complaints (Admins see all, Users see theirs)
 * tags: [Complaints]
 * security:
 * - bearerAuth: []
 * responses:
 * 200:
 * description: List of complaints
 */
router.get('/complaints', authenticate, (req, res, next) => {
    let query = \`SELECT * FROM complaints\`;
    let params = [];

    if (req.user.role !== 'admin') {
        query += \` WHERE userId = ?\`;
        params.push(req.user.id);
    }

    db.all(query, params, (err, rows) => {
        if (err) return next(err);
        res.json(rows);
    });
});

/**
 * @swagger
 * /api/complaints/{id}/status:
 * put:
 * summary: Update complaint status (Admin only)
 * tags: [Complaints]
 * security:
 * - bearerAuth: []
 * parameters:
 * - in: path
 * name: id
 * required: true
 * schema:
 * type: integer
 * requestBody:
 * required: true
 * content:
 * application/json:
 * schema:
 * type: object
 * properties:
 * status: { type: string, example: "In Progress" }
 * responses:
 * 200:
 * description: Status updated successfully
 */
router.put('/complaints/:id/status', authenticate, authorizeAdmin, (req, res, next) => {
    const { status } = req.body; // 'Pending', 'In Progress', 'Resolved'
    db.run(\`UPDATE complaints SET status = ? WHERE id = ?\`, 
        [status, req.params.id], 
        function(err) {
            if (err) return next(err);
            if (this.changes === 0) return res.status(404).json({ error: "Complaint not found" });
            res.json({ message: "Status updated successfully" });
        });
});

module.exports = router;
`;

fs.writeFileSync('./routes/api.js', apiCode);
console.log("Successfully overwrote routes/api.js with proper formatting!");