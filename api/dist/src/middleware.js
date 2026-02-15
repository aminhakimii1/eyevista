"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authRequired = authRequired;
exports.requireRole = requireRole;
const auth_1 = require("./auth");
function authRequired(req, res, next) {
    const header = req.header("authorization");
    if (!header?.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Missing Bearer token" });
    }
    const token = header.slice("Bearer ".length);
    try {
        req.user = (0, auth_1.verifyToken)(token);
        return next();
    }
    catch {
        return res.status(401).json({ error: "Invalid token" });
    }
}
function requireRole(...roles) {
    return (req, res, next) => {
        const role = req.user?.role;
        if (!role)
            return res.status(401).json({ error: "Not authenticated" });
        if (!roles.includes(role))
            return res.status(403).json({ error: "Forbidden" });
        return next();
    };
}
