import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export function configurePassport() {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: process.env.GOOGLE_CALLBACK_URL,
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value;
          if (!email) return done(new Error('No email from Google'), null);

          // Upsert user from Google profile
          let user = await prisma.user.findUnique({ where: { googleId: profile.id } });

          if (!user) {
            // Check if email already registered manually
            user = await prisma.user.findUnique({ where: { email } });
            if (user) {
              // Link Google account to existing user
              user = await prisma.user.update({
                where: { email },
                data: {
                  googleId: profile.id,
                  isEmailVerified: true,
                  avatar: profile.photos?.[0]?.value ?? user.avatar,
                },
              });
            } else {
              // Create new user from Google
              user = await prisma.user.create({
                data: {
                  name: profile.displayName,
                  email,
                  googleId: profile.id,
                  isEmailVerified: true,
                  avatar: profile.photos?.[0]?.value,
                },
              });
            }
          }

          return done(null, user);
        } catch (err) {
          return done(err, null);
        }
      }
    )
  );
}
