import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { Resend } from "resend";

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // In-memory OTP store (for demo purposes)
  const otpStore = new Map<string, { otp: string, expires: number }>();

  // Send OTP
  app.post("/api/send-otp", async (req, res) => {
    const { rollNo, email } = req.body;
    if (!rollNo || !email) return res.status(400).json({ error: "Missing rollNo or email" });

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    otpStore.set(rollNo, { otp, expires: Date.now() + 5 * 60 * 1000 }); // 5 mins

    console.log(`[OTP] For ${rollNo} (${email}): ${otp}`);
    
    if (resend) {
      try {
        await resend.emails.send({
          from: 'MIT VPU Attendance <onboarding@resend.dev>',
          to: email,
          subject: 'Your MIT VPU Login OTP',
          html: `
            <div style="font-family: sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
              <h2 style="color: #2563eb;">MIT VPU Attendance System</h2>
              <p>Hello,</p>
              <p>Your one-time password (OTP) for logging into the MIT VPU Autonomous Attendance System is:</p>
              <div style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #1e40af; padding: 20px 0;">
                ${otp}
              </div>
              <p style="color: #666; font-size: 14px;">This OTP is valid for 5 minutes. If you did not request this, please ignore this email.</p>
              <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
              <p style="font-size: 12px; color: #999;">MIT Vishwaprayag University - Autonomous System</p>
            </div>
          `
        });
        console.log(`[RESEND] OTP sent to ${email}`);
      } catch (error) {
        console.error('[RESEND ERROR]', error);
      }
    } else {
      console.log(`[NOTIFICATION] To: ${email}, Type: OTP, Message: Your MIT VPU login OTP is ${otp}`);
    }
    
    res.json({ success: true, message: resend ? "OTP sent to your email" : "OTP sent successfully (Check server logs)" });
  });

  // Verify OTP
  app.post("/api/verify-otp", (req, res) => {
    const { rollNo, otp } = req.body;
    const stored = otpStore.get(rollNo);

    if (!stored) return res.status(400).json({ error: "OTP not requested or expired" });
    if (stored.expires < Date.now()) {
      otpStore.delete(rollNo);
      return res.status(400).json({ error: "OTP expired" });
    }
    if (stored.otp !== otp) return res.status(400).json({ error: "Invalid OTP" });

    otpStore.delete(rollNo);
    res.json({ success: true });
  });

  // Check if user exists (Mock for now, as we don't have admin SDK initialized)
  app.post("/api/check-user", (req, res) => {
    const { rollNo } = req.body;
    // For demo: we'll assume 'admin' exists to avoid permission issues during login check
    res.json({ exists: rollNo === 'admin' }); 
  });

  // Mock email/SMS sending
  app.post("/api/notify", async (req, res) => {
    const { type, studentId, rollNo, message, email } = req.body;
    console.log(`[NOTIFICATION] To: ${studentId} (${rollNo}), Type: ${type}, Message: ${message}`);
    
    if (resend && email) {
      try {
        await resend.emails.send({
          from: 'MIT VPU Alerts <onboarding@resend.dev>',
          to: email,
          subject: `MIT VPU Alert: ${type.replace('_', ' ').toUpperCase()}`,
          html: `
            <div style="font-family: sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
              <h2 style="color: #2563eb;">MIT VPU Alert</h2>
              <p>${message}</p>
              <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
              <p style="font-size: 12px; color: #999;">MIT Vishwaprayag University - Autonomous System</p>
            </div>
          `
        });
      } catch (error) {
        console.error('[RESEND ERROR]', error);
      }
    }
    
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
