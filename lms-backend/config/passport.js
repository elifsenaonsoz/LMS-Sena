
const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const MicrosoftStrategy = require("passport-microsoft").Strategy;
const prisma = require("../prisma/client");
const dotenv = require("dotenv");
const path = require("path");

// Load oauth.env if not loaded, or rely on main app loading it (safest to load explicitly if standalone)
// But ideally, app.js should load it. Let's assume app.js loads it or we load it here to be safe.
dotenv.config({ path: path.resolve(__dirname, "../oauth.env") });

passport.serializeUser((user, done) => {
    done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
    try {
        const user = await prisma.user.findUnique({ where: { id } });
        done(null, user);
    } catch (err) {
        done(err, null);
    }
});

// Helper to find/create user
const handleOAuthUser = async (provider, profile, done) => {
    try {
        const email = profile.emails && profile.emails[0] ? profile.emails[0].value : null;
        if (!email) {
            return done(new Error("No email found in OAuth profile"), null);
        }

        let user = await prisma.user.findUnique({ where: { email } });

        if (!user) {
            // Create new user (Student by default)
            // Password is random hash since they login via OAuth
            const bcrypt = require("bcrypt");
            const randomPass = Math.random().toString(36).slice(-8);
            const hash = await bcrypt.hash(randomPass, 10);

            user = await prisma.user.create({
                data: {
                    email,
                    name: profile.displayName || email.split("@")[0],
                    password: hash,
                    role: "STUDENT",
                },
            });
        }

        return done(null, user);
    } catch (err) {
        return done(err, null);
    }
};

// Google Strategy
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    passport.use(
        new GoogleStrategy(
            {
                clientID: process.env.GOOGLE_CLIENT_ID,
                clientSecret: process.env.GOOGLE_CLIENT_SECRET,
                callbackURL: process.env.GOOGLE_CALLBACK_URL || "/api/auth/google/callback",
            },
            (accessToken, refreshToken, profile, done) => {
                handleOAuthUser("google", profile, done);
            }
        )
    );
    console.log("✅ Google OAuth Strategy configured");
} else {
    console.log("⚠️ Google OAuth skipped (missing vars)");
}

// Microsoft Strategy
if (process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET) {
    passport.use(
        new MicrosoftStrategy(
            {
                clientID: process.env.MICROSOFT_CLIENT_ID,
                clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
                callbackURL: process.env.MICROSOFT_CALLBACK_URL || "/api/auth/microsoft/callback",
                scope: ["user.read"],
                tenant: process.env.MICROSOFT_TENANT_ID || "common"
            },
            (accessToken, refreshToken, profile, done) => {
                handleOAuthUser("microsoft", profile, done);
            }
        )
    );
    console.log("✅ Microsoft OAuth Strategy configured");
} else {
    console.log("⚠️ Microsoft OAuth skipped (missing vars)");
}

module.exports = passport;
