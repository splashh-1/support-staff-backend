const jwt = require('jsonwebtoken');
const SECRET_KEY = "super_secret_key_for_development";

const authenticate = (req, res, next) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: "Access Denied. No token provided." });

    try {
        const verified = jwt.verify(token, SECRET_KEY);
        req.user = verified;
        next();
    } catch (err) {
        res.status(400).json({ error: "Invalid Token" });
    }
};

const authorizeAdmin = (req, res, next) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({ error: "Access Denied. Admin privileges required." });
    }
    next();
};

// Allows Admins, Govt, and Support Agents to resolve issues
const authorizeResolver = (req, res, next) => {
    const allowedRoles = ['admin', 'govt', 'agent'];
    if (!allowedRoles.includes(req.user.role)) {
        return res.status(403).json({ error: "Access Denied. Resolver privileges required." });
    }
    next();
};

module.exports = { authenticate, authorizeAdmin, authorizeResolver, SECRET_KEY };