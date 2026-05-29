import express from "express";
import Ride from "../models/Ride.js";
import authMiddleware from "../middlewares/auth.middleware.js"; // تأكد من اسم ومكان الميديالوير عندك
import Driver from "../models/Driver.js"; // تأكد من اسم ومكان موديل السواق عندك
const router = express.Router();

// إنشاء رحلة جديدة
router.post("/", authMiddleware, async (req, res) => {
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
  const rideId = req.params.id;
  const driver = await Driver.findOne({ userId: req.userId });
  if (!driver) {
    return res.status(403).json({ message: "You are not a driver" });
  }
  const ride = await Ride.findById(rideId);
  if (!ride) {
    return res.status(404).json({ message: "Ride not found" });
  }
  if (ride.driverId.toString() !== req.userId) {
    return res
      .status(403)
      .json({ message: "Only the assigned driver can start the ride" });
  }
  if (ride.status !== "accepted") {
    return res.status(400).json({ message: "Ride cannot be started" });
  }
  ride.status = "started";
  ride.startTime = new Date();
  const driver = await Driver.findById(ride.driverId);
  driver.isAvailable = false; // اجعل السائق غير متاح أثناء الرحلة
  await driver.save();
  await ride.save();
  const updateRide = await Ride.findById(ride._id)
    .populate("passengerId", "username email")
    .populate("driverId", "username email");
  res.status(200).json(updateRide);
});

export default router;
