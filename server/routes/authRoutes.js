
const express = require("express");
const router = express.Router();

const STAFF_USERNAME = "admin";
const STAFF_PASSWORD = "admin123";

// Staff login API
router.post("/login", (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: "Username and password are required",
      });
    }

    if (
      username !== STAFF_USERNAME ||
      password !== STAFF_PASSWORD
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid username or password",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Login successful",
      user: {
        id: 1,
        username: "admin",
        role: "Staff",
      },
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong during login",
    });
  }
});

module.exports = router;
