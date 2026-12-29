import Group from "../models/group.model.js";
import User from "../models/user.model.js";
import mongoose from "mongoose";

export const createGroup = async (req, res) => {
  try {
    const { name, description } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Group name is required.",
      });
    }

    const group = await Group.create({
      name: name.trim(),
      description: description?.trim() || "",
      owner: req.user._id,
      members: [
        {
          user: req.user._id,
          role: "owner",
        },
      ],
    });

    return res.status(201).json({
      success: true,
      message: "Group created successfully.",
      group,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Group creation failed.",
      error: error.message,
    });
  }
};

export const getOwnedGroups = async (req, res) => {

  try {
    const groups = await Group.find({
      owner: req.user._id,
    });

    return res.status(200).json({
      success: true,
      groups
    })
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to get groups.",
    });
  }

};

export const getGroupById = async (req, res) => {
  try {
    const { groupId } = req.params;

    if (!mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID.",
      });
    }

    const group = await Group.findById(groupId);

    if (!group) {
      return res.status(404).json({
        success: false,
        message: "Group not found.",
      });
    }

    const isOwner = group.owner.equals(req.user._id);

    const isMember = group.members.some((member) =>
      member.user.equals(req.user._id)
    );

    if (!isOwner && !isMember) {
      return res.status(404).json({
        success: false,
        message: "Group not found.",
      });
    }

    return res.status(200).json({
      success: true,
      group,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to get group.",
    });
  }
};

export const addMember = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { userId } = req.body;

    if (
      !mongoose.isValidObjectId(groupId) ||
      !mongoose.isValidObjectId(userId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid group ID and user ID are required.",
      });
    }

    const group = await Group.findById(groupId);

    if (!group) {
      return res.status(404).json({
        success: false,
        message: "Group not found.",
      });
    }

    const isOwner = group.owner.equals(req.user._id);

    const isMember = group.members.some((member) =>
      member.user.equals(req.user._id)
    );

    if (!isOwner && !isMember) {
      return res.status(404).json({
        success: false,
        message: "Group not found.",
      });
    }

    if (!isOwner) {
      return res.status(403).json({
        success: false,
        message: "Only the group owner can add members.",
      });
    }


    const userToAdd = await User.findById(userId);

    if (!userToAdd) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }


    const updatedGroup = await Group.findOneAndUpdate(
      {
        _id: groupId,
        "members.user": { $ne: userToAdd._id },
      },
      {
        $push: {
          members: {
            user: userToAdd._id,
            role: "member",
          },
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!updatedGroup) {
      return res.status(409).json({
        success: false,
        message: "User is already a member of this group.",
      });
    }

    return res.status(201).json({
      success: true,
      message: "Member added successfully.",
      group: updatedGroup,
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to add member.",
    });
  }
};

export const removeMember = async (req, res) => {
  try {
    const { groupId, userId } = req.params;

    if (!mongoose.isValidObjectId(groupId) || !mongoose.isValidObjectId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Valid group ID and user ID are required.",
      });
    }

    const group = await Group.findById(groupId);

    if (!group) {
      return res.status(404).json({
        success: false,
        message: "Group not found."
      });
    }

    const isOwner = group.owner.equals(req.user._id);

    const isMember = group.members.some((member) =>
      member.user.equals(req.user._id)
    );

    if (!isMember && !isOwner) {
      return res.status(404).json({
        success: false,
        message: "Group not found.",
      });
    }

    if (!isOwner) {
      return res.status(403).json({
        success: false,
        message: "Only the group owner can remove members.",
      });
    }

    if (group.owner.equals(userId)) {
      return res.status(403).json({
        success: false,
        message: "Owner cannot be removed from the group.",
      });
    }

    const updatedGroup = await Group.findOneAndUpdate(
      { _id: groupId, "members.user": userId },
      { $pull: { members: { user: userId } } },
      { returnDocument: "after" },
    );

    if (!updatedGroup) {
      return res.status(404).json({
        success: false,
        message: "Member not found in group."
      })
    }

    return res.status(200).json({
      success: true,
      message: "Member removed successfully.",
      group: updatedGroup,
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Failed to remove member.",
    });
  }
};