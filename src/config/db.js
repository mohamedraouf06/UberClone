import mongoose from "mongoose";
async function connectDB() {
  try {
    await mongoose.connect(
      "mongodb+srv://raoufwebdev_db_user:todo123@todo.2zrvuld.mongodb.net/?appName=Todo",
    );
    console.log(
      "Database connected successfulllllllllllllllllllllllllllllllllllly",
    );
  } catch (err) {
    console.error("Failed to connect to MongoDB", err);
  }
}
export default connectDB;
