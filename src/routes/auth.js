import express from "express";
import User from "../models/User.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import authMiddleware from "../middlewares/auth.middleware.js";
import Driver from "../models/Driver.js";
import { body, validationResult } from "express-validator";
import cors from "cors";
app.use(
  cors({
    origin: "http://localhost:5173",
  }),
);
const router = express.Router();

const registrationValidation = [
  body("username").trim().notEmpty().withMessage("Username is required"),
  body("email").isEmail().withMessage("Valid email is required"),
  body("password")
    .isLength({ min: 8 })
    .withMessage("Password must be at least 8 characters long"),
];
router.post("/register", registrationValidation, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  const { username, email, password, role } = req.body;

  // 1. التشييك أول حاجة خالص قبل أي تعامل مع الداتابيز
  if (!email || !password || !username) {
    return res.status(400).json({ message: "All fields are required" });
  }

  try {
    // 2. الداتابيز تشتغل هنا وأنت مطمن إن الإيميل موجود ومبعوت
    const existingUser = await User.findOne({
      email: email.trim().toLowerCase(),
    });
    if (existingUser) {
      return res.status(400).json({ message: "Email already in use" });
    }

    // 3. التشفير
    const hashedPassword = await bcrypt.hash(password, 10);
    // 4. إنشاء وحفظ في خطوة واحدة بـ Create
    const newUser = await User.create({
      username: username.trim(),
      email: email.trim().toLowerCase(),
      password: hashedPassword,
      role: role || "user", // حماية عشان لو مبعتش رول ياخد يوزر تلقائي
    });
    // create driver profile if the user is a driver
    if (newUser.role === "driver") {
      const driver = new Driver({
        userId: newUser._id,
      });
      await driver.save();
    }

    // 5. حركة صايعة لمسح الباسورد من الرد الناتجة في الـ Postman
    const userObject = newUser.toObject();
    delete userObject.password;

    // الـ Object المدمج والنظيف
    res.status(201).json({
      message: "User registered successfully",
      user: userObject,
    });
  } catch (error) {
    console.error("Error registering user:", error);
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: "All fields are required" });
  }
  try {
    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
      return res.status(400).json({ message: "Invalid credentials" });
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials" });
    }
    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET || "HTQKMMZE8832920EWQPL",
      {
        expiresIn: "1h",
      },
    );
    const userObject = user.toObject();
    delete userObject.password;
    res.status(200).json({
      message: "user logged in successfully",
      user: userObject,
      token,
    });
  } catch (error) {
    console.error("Error logging in user:", error);
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/profile", authMiddleware, async (req, res) => {
  try {
    res
      .status(200)
      .json({ message: "This is a profile route", userId: req.userId });
  } catch (error) {
    console.error("Error fetching profile:", error);
    res.status(500).json({ message: "Server error" });
  }
});
export default router;
