import express from "express";

const app = express();
app.use(express.json());

// auth middlreware
app.use((req, res, nxt) => {
  if (req.get("x-hub-key") !== process.env.HUB_INTERNAL_KEY) {
    res.sendStatus(401);
  }
  nxt();
});

app.get("/health", (req, res) => {
  res.json({ ok: true });
});
