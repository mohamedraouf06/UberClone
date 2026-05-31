import express from "express";
import Ride from "../models/Ride.js";
import authMiddleware from "../middlewares/auth.middleware.js"; // تأكد من اسم ومكان الميديالوير عندك
import Driver from "../models/Driver.js"; // تأكد من اسم ومكان موديل السواق عندك
import User from "../models/User.js";
import { body, validationResult } from "express-validator";
const router = express.Router();

const registrationValidation = [
  body("pickupLocation")
    .trim()
    .notEmpty()
    .withMessage("Pickup location is required"),
  body("dropoffLocation")
    .trim()
    .notEmpty()
    .withMessage("Dropoff location is required"),
];
// إنشاء رحلة جديدة
router.post("/", registrationValidation, authMiddleware, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const user = await User.findById(req.userId);
  // check the user role
  if (user.role !== "user") {
    return res
      .status(403)
      .json({ message: "Only passengers can request rides" });
  }
  const { pickupLocation, dropoffLocation } = req.body;

  // تشيك سريع على الداتا المطلوبة
  if (!pickupLocation || !dropoffLocation) {
    return res
      .status(400)
      .json({ message: "Pickup and dropoff locations are required" });
  }

  try {
    const newRide = new Ride({
      passengerId: req.userId,
      driverId: null, // في البداية ما فيش سواق معين
      pickupLocation,
      dropoffLocation,
      status: "requested",
    });

    await newRide.save();

    return res.status(201).json(newRide);
  } catch (error) {
    console.error("Error creating ride:", error);
    return res.status(500).json({ message: "Error creating ride", error });
  }
});

// الحصول على كل الرحلات للمستخدم الحالي سواء كان راكب أو سائق
router.get("/", authMiddleware, async (req, res) => {
  try {
    const rides = await Ride.find({
      $or: [{ passengerId: req.userId }, { driverId: req.userId }],
    })
      .sort({ createdAt: -1 })
      .populate("passengerId", "username email")
      .populate("driverId", "username email");
    res.status(200).json(rides);
  } catch (error) {
    console.error("Error fetching rides:", error);
    return res.status(500).json({ message: "Error fetching rides", error });
  }

  return res.status(200).json(rides);
});

// الحصول على رحلة معينة
router.get("/:id", authMiddleware, async (req, res) => {
  const rideId = req.params.id;

  try {
    const ride = await Ride.findById(rideId)
      .populate("passengerId", "username email")
      .populate("driverId", "username email");

    if (!ride) {
      return res.status(404).json({ message: "Ride not found" });
    }
    const isPassenger = ride.passengerId._id.toString() === req.userId;
    const isDriver =
      ride.driverId && ride.driverId._id.toString() === req.userId;
    if (!isPassenger && !isDriver) {
      return res.status(403).json({ message: "Access denied" });
    }

    res.status(200).json(ride);
  } catch (error) {
    console.error("Error fetching ride:", error);
    return res.status(500).json({ message: "Error fetching ride", error });
  }
});

router.put(
  "/accept/:id",
  authMiddleware, // بيفك التوكن ويجيب req.userId
  async (req, res) => {
    const rideId = req.params.id;

    // 1. بندور على السواق بالـ userId بتاعه
    let driver = await Driver.findOne({ userId: req.userId });

    // 💡 الحل السحري: لو ملقيناش سواق، بنعمله ملف فوراً جوه الرووت برمجياً بشكل صح!
    if (!driver) {
      driver = await Driver.create({
        userId: req.userId,
        isAvailable: true, // بنخليه متاح بالمرة
      });
    }

    // 2. نتشيك على الإتاحة
    if (!driver.isAvailable) {
      return res.status(403).json({ message: "You are currently unavailable" });
    }

    // 3. بنجيب الرحلة
    const ride = await Ride.findById(rideId);
    if (!ride) {
      return res.status(404).json({ message: "Ride not found" });
    }

    // 4. نتشيك على حالة الرحلة
    if (ride.status !== "requested") {
      return res.status(400).json({ message: "Ride cannot be accepted" });
    }

    if (ride.driverId) {
      return res.status(400).json({ message: "Ride already has a driver" });
    }

    // 5. تعديل البيانات في الـ RAM
    ride.driverId = driver._id; // بنربط الرحلة بـ الـ _id بتاع السواق
    ride.status = "accepted";
    driver.isAvailable = false; // السواق خلاص بقا مشغول بالرحلة دي

    // 6. الحفظ الفعلي في الداتابيز
    await driver.save();
    await ride.save();

    // 7. الرد بالنتيجة
    res.status(200).json(ride);
  },
);

router.put("/start/:id", authMiddleware, async (req, res) => {
  // Find the ride by its ID from parameters
  const ride = await Ride.findById(req.params.id);
  if (!ride) {
    return res.status(404).json({ message: "Ride not found" });
  }

  // Find the driver document using the userId from the request object
  const driver = await Driver.findOne({ userId: req.userId });

  if (!driver) {
    return res.status(404).json({ message: "Driver not found" });
  } else {
    console.log("Driver found:", driver);
  }

  // Verify if the current driver's _id matches the assigned driverId on the ride
  if (ride.driverId.toString() !== driver._id.toString()) {
    return res
      .status(403)
      .json({ message: "Only the assigned driver can start the ride" });
  }

  // Check if the ride is in the correct status to be started
  if (ride.status !== "accepted") {
    return res.status(400).json({ message: "Ride cannot be started" });
  }

  // Update ride status and timestamps in RAM
  ride.status = "started";
  ride.startTime = new Date();

  // Set driver availability to false during the trip
  driver.isAvailable = false;

  // Save updates to database
  await driver.save();
  await ride.save();

  // Populate related documents and send response
  const updateRide = await Ride.findById(ride._id)
    .populate("passengerId", "username email")
    .populate("driverId", "username email");

  res
    .status(200)
    .json({ updateRide, message: "Ride started successfullllllllllllllly" });
});

router.put("/complete/:id", authMiddleware, async (req, res) => {
  const ride = await Ride.findById(req.params.id);
  if (!ride) {
    return res.status(404).json({ message: "Ride not found" });
  }
  const driver = await Driver.findOne({ userId: req.userId });
  if (!driver) {
    return res.status(404).json({ message: "Driver not found" });
  }
  if (ride.driverId.toString() !== driver._id.toString()) {
    return res
      .status(403)
      .json({ message: "Only the assigned driver can complete the ride" });
  }
  if (ride.status !== "started") {
    return res.status(400).json({ message: "Ride cannot be completed" });
  }
  ride.status = "completed";
  ride.endTime = new Date();
  driver.isAvailable = true;
  await driver.save();
  await ride.save();
  const updatedRide = await Ride.findById(ride._id)
    .populate("passengerId", "username email")
    .populate("driverId", "username email");
  res.status(200).json({ updatedRide, message: "Ride completed successfully" });
});
export default router;
