import mongoose from "mongoose";

const rideSchema = new mongoose.Schema(
  {
    passengerId: {
      type: mongoose.Schema.ObjectId,
      ref: "User",
      required: true,
    },
    driverId: {
      type: mongoose.Schema.ObjectId,
      ref: "User",
      required: false,
      default: null,
    },
    pickupLocation: {
      type: String,
      trim: true,
      required: true,
    },
    dropoffLocation: {
      type: String,
      trim: true,
      required: true,
    },
    status: {
      type: String,
      enum: ["requested", "accepted", "started", "completed", "cancelled"],
      default: "requested",
    },
    fare: {
      type: Number,
      default: 0,
      required: true,
    },
    startTime: {
      type: Date,
      default: Date.now,
    },
    endTime: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);
const Ride = mongoose.model("Ride", rideSchema);
export default Ride;
