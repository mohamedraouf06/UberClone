dotenv.config(); // to load environment variables from .env file
import express from "express";
const app = express();
import dotenv from "dotenv";
import connectDB from "./config/db.js";
import authRouter from "./routes/auth.js";
import rideRouter from "./routes/rides.js";
import cors from "cors";
app.use(
  cors({
    origin: "http://localhost:5173",
  }),
);
app.use(express.json());
connectDB();

app.use("/api/auth", authRouter);
app.use("/api/rides", rideRouter);

app.listen(3000, () => {
  console.log("Server is running on port 3000");
});
