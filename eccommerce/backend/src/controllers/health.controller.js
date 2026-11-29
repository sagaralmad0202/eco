const healthService = require("../services/health.service");

async function getHealth(req, res) {
  try {
    const health = await healthService.getHealth();
    res.json({ success: true, ...health });
  } catch (error) {
    res.status(503).json({
      success: false,
      status: "unhealthy",
      database: "disconnected",
      message: error.message,
    });
  }
}

module.exports = { getHealth };
