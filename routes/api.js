const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../database');
const { authenticate, authorizeAdmin, authorizeResolver, SECRET_KEY } = require('../middleware/auth');

const router = express.Router();

// UPDATE: Register now handles Agent Specialties
router.post('/register', async (req, res, next) => {
    try {
        const { username, password, role, specialties } = req.body;
        const hashedPassword = await bcrypt.hash(password, 10);
        const validRoles = ['admin', 'govt', 'agent', 'user'];
        const userRole = validRoles.includes(role) ? role : 'user';

        db.query(`INSERT INTO users (username, password, role) VALUES (?, ?, ?)`, 
            [username, hashedPassword, userRole], 
            (err, results) => {
                if (err) return err.code === 'ER_DUP_ENTRY' ? next(new Error("Username already exists")) : next(err);
                
                const newUserId = results.insertId;

                // If user is an agent and specialties are provided, insert them
                if (userRole === 'agent' && specialties && Array.isArray(specialties) && specialties.length > 0) {
                    const values = specialties.map(spec => [newUserId, spec]);
                    db.query(`INSERT INTO user_specialties (userId, specialty) VALUES ?`, [values], (err) => {
                        if (err) return next(err);
                        res.status(201).json({ message: "Agent registered with specialties", userId: newUserId, role: userRole });
                    });
                } else {
                    res.status(201).json({ message: "User registered successfully", userId: newUserId, role: userRole });
                }
            });
    } catch (err) { next(err); }
});

router.post('/login', (req, res, next) => {
    const { username, password } = req.body;
    db.query(`SELECT * FROM users WHERE username = ?`, [username], async (err, results) => {
        if (err) return next(err);
        const user = results[0];
        if (!user) return res.status(404).json({ error: "User not found" });

        const validPass = await bcrypt.compare(password, user.password);
        if (!validPass) return res.status(401).json({ error: "Invalid password" });

        const token = jwt.sign({ id: user.id, role: user.role }, SECRET_KEY, { expiresIn: '1h' });
        res.json({ token, role: user.role, userId: user.id });
    });
});

router.put('/user/password', authenticate, (req, res, next) => {
    const { oldPassword, newPassword } = req.body;
    if (!oldPassword || !newPassword) return res.status(400).json({ error: "Both old and new passwords are required." });

    db.query(`SELECT password FROM users WHERE id = ?`, [req.user.id], async (err, results) => {
        if (err) return next(err);
        if (results.length === 0) return res.status(404).json({ error: "User not found" });

        const validPass = await bcrypt.compare(oldPassword, results[0].password);
        if (!validPass) return res.status(401).json({ error: "Incorrect old password" });

        const hashedNew = await bcrypt.hash(newPassword, 10);
        db.query(`UPDATE users SET password = ? WHERE id = ?`, [hashedNew, req.user.id], (err) => {
            if (err) return next(err);
            res.json({ message: "Password updated successfully" });
        });
    });
});

router.put('/agent/status', authenticate, (req, res, next) => {
    if (req.user.role !== 'agent') return res.status(403).json({ error: "Only agents can change online status" });
    const { isOnline } = req.body;
    db.query(`UPDATE users SET isOnline = ? WHERE id = ?`, [isOnline ? 1 : 0, req.user.id], (err) => {
        if (err) return next(err);
        res.json({ message: `Agent status updated to ${isOnline ? 'Online' : 'Offline'}` });
    });
});

router.post('/agent/specialties', authenticate, (req, res, next) => {
    if (req.user.role !== 'agent') return res.status(403).json({ error: "Only agents can set their specialties." });
    const { specialties } = req.body; 
    
    if (!Array.isArray(specialties)) return res.status(400).json({ error: "Specialties must be an array" });

    db.query(`DELETE FROM user_specialties WHERE userId = ?`, [req.user.id], (err) => {
        if (err) return next(err);
        if (specialties.length === 0) return res.json({ message: "Specialties cleared. Agent will not receive tickets." });
        
        const values = specialties.map(spec => [req.user.id, spec]);
        db.query(`INSERT INTO user_specialties (userId, specialty) VALUES ?`, [values], (err) => {
            if (err) return next(err);
            res.json({ message: "Agent specialties updated successfully", specialties });
        });
    });
});

router.post('/complaints', authenticate, (req, res, next) => {
    const { category, title, description } = req.body;
    if (!category) return res.status(400).json({ error: "Category is required." });

    db.query(`SELECT setting_value FROM system_settings WHERE setting_key = 'auto_assign'`, (err, results) => {
        if (err) return next(err);
        const isAutoAssignOn = results[0] && results[0].setting_value === 'true';

        if (isAutoAssignOn) {
            const findAgentQuery = `
                SELECT u.id, COUNT(c.id) as active_tickets
                FROM users u
                JOIN user_specialties us ON u.id = us.userId
                LEFT JOIN complaints c ON u.id = c.assignedTo AND c.status != 'Resolved'
                WHERE u.role = 'agent' AND u.isOnline = 1 AND us.specialty = ?
                GROUP BY u.id
                ORDER BY active_tickets ASC
                LIMIT 1
            `;
            db.query(findAgentQuery, [category], (err, results) => {
                if (err) return next(err);
                const agent = results[0];
                const assignedTo = agent ? agent.id : null;
                
                db.query(`INSERT INTO complaints (userId, assignedTo, category, title, description) VALUES (?, ?, ?, ?, ?)`,
                    [req.user.id, assignedTo, category, title, description],
                    (err, results) => {
                        if (err) return next(err);
                        const msg = assignedTo ? assignedTo : "Unassigned (No agents online for this category)";
                        res.status(201).json({ message: "Complaint filed", complaintId: results.insertId, assignedToAgent: msg });
                    });
            });
        } else {
            db.query(`INSERT INTO complaints (userId, assignedTo, category, title, description) VALUES (?, NULL, ?, ?, ?)`,
                [req.user.id, category, title, description],
                (err, results) => {
                    if (err) return next(err);
                    res.status(201).json({ message: "Complaint filed", complaintId: results.insertId, assignedToAgent: "Unassigned (Auto-Assign is OFF)" });
                });
        }
    });
});

router.get('/complaints', authenticate, (req, res, next) => {
    let query = `
        SELECT c.*, u.username as assignedAgentName, r.username as resolvedByName
        FROM complaints c
        LEFT JOIN users u ON c.assignedTo = u.id
        LEFT JOIN users r ON c.resolvedBy = r.id
    `;
    let params = [];

    if (req.user.role === 'user') { query += ` WHERE c.userId = ?`; params.push(req.user.id); } 
    else if (req.user.role === 'agent') { query += ` WHERE c.assignedTo = ?`; params.push(req.user.id); }

    db.query(query, params, (err, rows) => {
        if (err) return next(err);
        res.json(rows);
    });
});

router.get('/dashboard/agents', authenticate, authorizeAdmin, (req, res, next) => {
    const agentStatsQuery = `
        SELECT u.id, u.username, u.isOnline,
               COUNT(c.id) AS total_assigned,
               SUM(CASE WHEN c.status = 'Resolved' THEN 1 ELSE 0 END) AS total_resolved,
               SUM(CASE WHEN c.status != 'Resolved' THEN 1 ELSE 0 END) AS active_tickets,
               ROUND(AVG(TIMESTAMPDIFF(MINUTE, c.createdAt, c.resolvedAt)), 2) AS avg_resolution_time_mins
        FROM users u
        LEFT JOIN complaints c ON u.id = c.assignedTo
        WHERE u.role = 'agent'
        GROUP BY u.id
    `;
    db.query(agentStatsQuery, [], (err, rows) => {
        if (err) return next(err);
        res.json(rows);
    });
});

router.get('/dashboard/tickets', authenticate, authorizeAdmin, (req, res, next) => {
    const ticketStatsQuery = `
        SELECT category,
               COUNT(*) as total_tickets,
               SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) as resolved_tickets,
               SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) as pending_tickets,
               SUM(CASE WHEN status = 'Escalated' THEN 1 ELSE 0 END) as escalated_tickets
        FROM complaints
        GROUP BY category
    `;
    db.query(ticketStatsQuery, [], (err, rows) => {
        if (err) return next(err);
        res.json(rows);
    });
});

router.put('/settings/auto-assign', authenticate, authorizeAdmin, (req, res, next) => {
    const { isEnabled } = req.body; 
    db.query(`UPDATE system_settings SET setting_value = ? WHERE setting_key = 'auto_assign'`, [isEnabled ? 'true' : 'false'], (err) => {
        if (err) return next(err);
        res.json({ message: `Auto-assign is now ${isEnabled ? 'ON' : 'OFF'}` });
    });
});

router.put('/complaints/:id/assign', authenticate, authorizeAdmin, (req, res, next) => {
    const { agentId } = req.body;
    db.query(`UPDATE complaints SET assignedTo = ?, status = 'Pending' WHERE id = ?`, [agentId, req.params.id], (err, results) => {
            if (err) return next(err);
            if (results.affectedRows === 0) return res.status(404).json({ error: "Complaint not found" });
            res.json({ message: "Ticket manually assigned to agent ID " + agentId });
        });
});

router.put('/complaints/:id/transfer', authenticate, (req, res, next) => {
    if (req.user.role !== 'agent') return res.status(403).json({ error: "Only agents can transfer tickets" });
    db.query(`UPDATE complaints SET assignedTo = NULL, status = 'Escalated' WHERE id = ? AND assignedTo = ?`, [req.params.id, req.user.id], (err, results) => {
            if (err) return next(err);
            if (results.affectedRows === 0) return res.status(404).json({ error: "Ticket not found or not assigned to you" });
            res.json({ message: "Ticket escalated and sent to Admin queue" });
        });
});

router.put('/complaints/:id/resolve', authenticate, authorizeResolver, (req, res, next) => {
    const { resolutionNote } = req.body; 
    if (!resolutionNote) return res.status(400).json({ error: "Resolution note is required." });

    db.query(`UPDATE complaints SET status = 'Resolved', resolution_notes = ?, resolvedAt = CURRENT_TIMESTAMP, resolvedBy = ? WHERE id = ?`, 
        [resolutionNote, req.user.id, req.params.id], (err, results) => {
            if (err) return next(err);
            if (results.affectedRows === 0) return res.status(404).json({ error: "Complaint not found" });
            
            db.query(`SELECT createdAt, resolvedAt FROM complaints WHERE id = ?`, [req.params.id], (err, rows) => {
                if (err) return next(err);
                const created = rows[0].createdAt;
                const resolved = rows[0].resolvedAt;
                const resolveTimeMinutes = Math.floor((resolved - created) / 60000);
                res.json({ message: "Issue resolved", resolutionNote, resolveTimeMinutes: `${resolveTimeMinutes} minutes`, resolvedBy: req.user.id });
            });
        });
});

module.exports = router;