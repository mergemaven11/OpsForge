import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

const cookieName = "opsforge_demo_session";
const thirtyDaysInMs = 30 * 24 * 60 * 60 * 1000;

const opsforgeDemoSession: RequestHandler = (req, res, next) => {
  res.set("Cache-Control", "private, no-store");

  if (!process.env.SESSION_SECRET) {
    req.log.error("SESSION_SECRET is not configured for the demo session.");
    res.status(503).json({ error: "The demo session is temporarily unavailable." });
    return;
  }

  const signedSession = req.signedCookies?.[cookieName];
  const sessionId =
    typeof signedSession === "string" ? signedSession : randomUUID();

  if (typeof signedSession !== "string") {
    res.cookie(cookieName, sessionId, {
      signed: true,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/opsforge",
      maxAge: thirtyDaysInMs,
    });
  }

  res.locals.opsforgeSessionId = sessionId;
  next();
};

export default opsforgeDemoSession;
