import express from "express";
import authenticateUser from "../middleware/authenticateUser.js";
import { 
  createGroup,
  getOwnedGroups,
  getGroupById,
  addMember,
  removeMember,
} from "../controllers/group.controller.js";

const router = express.Router();

router.post("/", authenticateUser, createGroup);
router.get("/", authenticateUser, getOwnedGroups);
router.get("/:groupId", authenticateUser, getGroupById);
router.post("/:groupId/members", authenticateUser, addMember);
router.delete("/:groupId/members/:userId", authenticateUser, removeMember);

export default router;
