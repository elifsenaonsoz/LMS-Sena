const express = require("express");
const router = express.Router();
const { requireAuth } = require("../middleware/auth");
const controller = require("../controllers/courseContentController");

router.get("/courses/:courseId/content", requireAuth, controller.getCourseContent);
router.get("/courses/:courseId/modules", requireAuth, controller.getCourseModules);
router.post("/courses/:courseId/modules", requireAuth, controller.createModule);
router.post("/courses/:courseId/reorder", requireAuth, controller.reorderCourseContent);
router.post("/courses/:courseId/duplicate", requireAuth, controller.duplicateCourseContent);
router.post("/courses/:courseId/unlock", requireAuth, controller.unlockCourse);
router.get("/courses/:courseId/progress", requireAuth, controller.getCourseProgress);
router.post("/courses/:courseId/prerequisites", requireAuth, controller.updatePrerequisites);

router.put("/modules/:moduleId", requireAuth, controller.updateModule);
router.delete("/modules/:moduleId", requireAuth, controller.deleteModule);
router.post("/modules/:moduleId/reorder", requireAuth, controller.reorderModules);
router.get("/modules/:moduleId/items", requireAuth, controller.getModuleItems);
router.post("/modules/:moduleId/items", requireAuth, controller.createItem);
router.post("/modules/:moduleId/items/reorder", requireAuth, controller.reorderModuleItems);

router.put("/items/:itemId", requireAuth, controller.updateItem);
router.delete("/items/:itemId", requireAuth, controller.deleteItem);
router.post("/items/:itemId/unlock", requireAuth, controller.unlockItem);
router.post("/items/:itemId/complete", requireAuth, controller.completeItem);
router.post("/items/:itemId/progress", requireAuth, controller.postItemProgress);

module.exports = router;
