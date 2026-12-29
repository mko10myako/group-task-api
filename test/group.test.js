// i wrote outsider Act and Assert from memmory and only a couple of 2 secs peek
// and then get fix from Chloe
// syntax is confusing abit im working on it

import "dotenv/config";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

import app from "../src/app.js";
import User from "../src/models/user.model.js";
import Group from "../src/models/group.model.js";

let testUser;
let validToken;
let createdGroup;
let nonMemberUser;
let nonMemberToken;
let memberUser;
let memberToken;

before(async () => {
  await mongoose.connect(process.env.MONGO_URI_TEST);

  testUser = await User.create({
    name: "Group Test User",
    email: `group-test-${Date.now()}@example.com`,
    password: "password123",
  });

  validToken = jwt.sign(
    { userId: testUser._id.toString() },
    process.env.JWT_SECRET,
    { expiresIn: "5m" }
  );

  await User.deleteOne({ email: "nonmember@example.com" });
  nonMemberUser = await User.create({
    name: "Nonmember User",
    email: "nonmember@example.com",
    password: "password123"
  });

nonMemberToken = jwt.sign(
  { userId: nonMemberUser._id },
  process.env.JWT_SECRET,
  { expiresIn: process.env.JWT_EXPIRES_IN }
);

await User.deleteOne({ email: "member@example.com" });

memberUser = await User.create({
  name: "Member User",
  email: "member@example.com",
  password: "password123",
});

memberToken = jwt.sign(
  { userId: memberUser._id },
  process.env.JWT_SECRET,
  { expiresIn: process.env.JWT_EXPIRES_IN }
);

});

test("valid token creates a group", async () => {
  const response = await request(app)
    .post("/api/v1/groups")
    .set("Authorization", `Bearer ${validToken}`)
    .send({
      name: "Backend Team",
      description: "Group creation test",
    });

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.group.name, "Backend Team");
  assert.equal(response.body.group.description, "Group creation test");

  createdGroup = response.body.group;

  assert.equal(
  response.body.group.owner,
  testUser._id.toString()
);

assert.equal(response.body.group.members.length, 1);

assert.equal(
  response.body.group.members[0].user,
  testUser._id.toString()
);

assert.equal(
  response.body.group.members[0].role,
  "owner"
);

assert.deepEqual(
  Object.keys(response.body.group).sort(),
  [
    "__v",
    "_id",
    "createdAt",
    "description",
    "members",
    "name",
    "owner",
    "updatedAt",
  ].sort()
);
});



test("group: valid group ID returns one group" , async () => {
  const response = await request(app)

    .get(`/api/v1/groups/${createdGroup._id}`)
    .set("Authorization", `Bearer ${validToken}`)

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.group._id, createdGroup._id);
    });

test("group: missing name returns 400", async () => {
  const response = await request(app)
    .post("/api/v1/groups")
    .set("Authorization", `Bearer ${validToken}`)
    .send({
      description: "A group without a name",
    });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.success, false);
  
  assert.equal(
  response.body.message,
  "Group name is required."
);

});

test("group: malformed group ID returns 400", async () => {
  const response = await request(app)
    .get("/api/v1/groups/not-a-valid-id")
    .set("Authorization", `Bearer ${validToken}`);

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.success, false);
});

test("group: missing token returns 401", async () => {
  const response = await request(app)
    .post("/api/v1/groups")
    .send({
      name: "Unauthorized Group",
      description: "This must not be created",
    });

  assert.equal(response.statusCode, 401);
  assert.equal(response.body.success, false);
  assert.equal(
    response.body.message,
    "Authentication token is required."
  );
});

test("group: valid but nonexistent group ID returns 404", async () => {
  const missingGroupId = new mongoose.Types.ObjectId().toString();

  const response = await request(app)
  .get(`/api/v1/groups/${missingGroupId}`)
  .set("Authorization" , `Bearer ${validToken}`);

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, "Group not found.");

});

test("group: a logged-in nonmember requesting an existing group receives 404 so the API does not reveal that the group exists", async () => {
  const response = await request(app)
    .get(`/api/v1/groups/${createdGroup._id}`)
    .set("Authorization", `Bearer ${nonMemberToken}`);

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, "Group not found.");
});

test("group: a member who is not the owner can get the group", async () => {
  await Group.findByIdAndUpdate(createdGroup._id, {
    $push: {
      members: {
        user: memberUser._id,
        role: "member",
      },
    },
  });

  const response = await request(app)
    .get(`/api/v1/groups/${createdGroup._id}`)
    .set("Authorization", `Bearer ${memberToken}`);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.group._id, createdGroup._id);
});


test("group: owner can add a member", async () => {
  let owner;
  let userToAdd;
  let group;

  try {
    // Arrange
    owner = await User.create({
      name: "Add Member Owner",
      email: `owner-${Date.now()}@example.com`,
      password: "password123",
    });

    const ownerToken = jwt.sign(
      { userId: owner._id.toString() },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    userToAdd = await User.create({
      name: "User To Add",
      email: `member-${Date.now()}@example.com`,
      password: "password123",
    });

    group = await Group.create({
      name: "Add Member Group",
      owner: owner._id,
      members: [
        {
          user: owner._id,
          role: "owner",
        },
      ],
    });

    // Act
    const response = await request(app)
      .post(`/api/v1/groups/${group._id}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: userToAdd._id.toString() });

    // Assert the response
    assert.equal(response.statusCode, 201);
    assert.equal(response.body.success, true);

    assert.ok(
      response.body.group.members.some(
        (member) =>
          member.user === userToAdd._id.toString() &&
          member.role === "member"
      )
    );

    // Assert MongoDB saved the membership
    const savedGroup = await Group.findById(group._id);

    assert.equal(savedGroup.members.length, 2);

    assert.ok(
      savedGroup.members.some(
        (member) => member.user.equals(userToAdd._id)
      )
    );
  } finally {
    if (group?._id) {
      await Group.findByIdAndDelete(group._id);
    }

    if (userToAdd?._id) {
      await User.findByIdAndDelete(userToAdd._id);
    }

    if (owner?._id) {
      await User.findByIdAndDelete(owner._id);
    }
  }
});

test ("group: outsider cannot add a member", async () => {
  let owner;
  let outsider;
  let userToAdd;
  let group;

  try {
    owner = await User.create({
      name: "Group Owner",
      email: `owner-${Date.now()}@example.com`,
      password: "password123",
    });

    outsider = await User.create({
      name: "Outsider",
      email: `outsider-${Date.now()}@example.com`,
      password: "password123", 
    });

    const outsiderToken = jwt.sign(
      { userId: outsider._id.toString() },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    userToAdd = await User.create({
      name: "User Not Added",
      email: `not-added-${Date.now()}@example.com`,
      password: "password123",
    });

     group = await Group.create({
      name: "Outsider Test Group",
      owner: owner._id,
      members: [
        { user: owner._id, role: "owner" },
      ],
    });

    // Act
    const response = await request(app)
      .post(`/api/v1/groups/${group._id}/members`)
      .set("Authorization" , `Bearer ${outsiderToken}`)
      .send({ userId: userToAdd._id.toString() });


    // Assert
    assert.equal(response.statusCode, 404);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, "Group not found.");
    

  } finally {
    if (group?._id) {
      await Group.findByIdAndDelete(group._id);
    }

    if (userToAdd?._id) {
      await User.findByIdAndDelete(userToAdd._id);
    }

    if (outsider?._id) {
      await User.findByIdAndDelete(outsider._id);
    }

    if (owner?._id) {
      await User.findByIdAndDelete(owner._id);
    }
  }

});

test("group: outsider cannot remove a member", async () => {
  let owner;
  let memberToRemove;
  let outsider;
  let group;

  try {
    owner = await User.create({
      name: "Group Owner",
      email: `owner-${Date.now()}@example.com`,
      password: "password123",
    });

    memberToRemove = await User.create({
      name: "member to remove",
      email: `memberToRemove-${Date.now()}@example.com`,
      password: "password123",
    });

    outsider = await User.create({
      name: "outsider",
      email: `outsider-${Date.now()}@example.com`,
      password: "password123",
    });

    const outsiderToken = jwt.sign(
      {userId: outsider._id.toString()},
      process.env.JWT_SECRET,
      {expiresIn : process.env.JWT_EXPIRES_IN}
    );

    group = await Group.create({
      name: "Outsider tries to remove a member Group",
      owner: owner._id,
      members: [
        { user: owner._id, role: "owner" },
        { user: memberToRemove._id, role: "member" },
      ],
    });

    const response = await request (app) 
      .delete(`/api/v1/groups/${group._id}/members/${memberToRemove._id}`)
      .set("Authorization" , `Bearer ${outsiderToken}`);


    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, "Group not found." );

    const savedGroup = await Group.findById(group._id);

    assert.equal(savedGroup.members.some( (member) => member.user.equals(memberToRemove._id)),
    true 
    );
    
  } finally {
    if (group?._id) {
      await Group.findByIdAndDelete(group._id);
    }

    if (memberToRemove?._id) {
      await User.findByIdAndDelete(memberToRemove._id);
    }

    if (outsider?._id) {
      await User.findByIdAndDelete(outsider._id);
    }

    if (owner?._id) {
      await User.findByIdAndDelete(owner._id);
    }
  }
});
test("group: non-owner member cannot add a member", async () => {
  let owner;
  let nonOwnerMember;
  let userToAdd;
  let group;

  try {
    // Arrange
    owner = await User.create({
      name: "Group Owner",
      email: `owner-${Date.now()}@example.com`,
      password: "password123",
    });

    nonOwnerMember = await User.create({
      name: "Non-Owner Member",
      email: `non-owner-${Date.now()}@example.com`,
      password: "password123",
    });

    const nonOwnerToken = jwt.sign(
      { userId: nonOwnerMember._id.toString() },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    userToAdd = await User.create({
      name: "User Not Added",
      email: `not-added-${Date.now()}@example.com`,
      password: "password123",
    });

    group = await Group.create({
      name: "Owner Permission Group",
      owner: owner._id,
      members: [
        { user: owner._id, role: "owner" },
        { user: nonOwnerMember._id, role: "member" },
      ],
    });

    // Act
    const response = await request(app)
      .post(`/api/v1/groups/${group._id}/members`)
      .set("Authorization", `Bearer ${nonOwnerToken}`)
      .send({ userId: userToAdd._id.toString() });

    // Assert response
    assert.equal(response.statusCode, 403);
    assert.equal(response.body.success, false);
    assert.equal(
      response.body.message,
      "Only the group owner can add members."
    );

    // Assert database did not change
    const savedGroup = await Group.findById(group._id);

    assert.equal(savedGroup.members.length, 2);

    assert.equal(
      savedGroup.members.some(
        (member) => member.user.equals(userToAdd._id)
      ),
      false
    );
  } finally {
    if (group?._id) {
      await Group.findByIdAndDelete(group._id);
    }

    if (userToAdd?._id) {
      await User.findByIdAndDelete(userToAdd._id);
    }

    if (nonOwnerMember?._id) {
      await User.findByIdAndDelete(nonOwnerMember._id);
    }

    if (owner?._id) {
      await User.findByIdAndDelete(owner._id);
    }
  }
});

test("group: non-owner member cannot remove a member", async () => {

let group;
let owner;
let nonOwnerMember;
let memberToRemove;

try {
  owner = await User.create({
    name: "owner",
    email: `owner-${Date.now()}@example.com`,
    password: "password123"
  });

  nonOwnerMember = await User.create({
    name: "non-owner member",
    email: `nonOwnerMember-${Date.now()}@example.com`,
    password: "password123"
  });

  const nonOwnerMemberToken = jwt.sign(
    { userId: nonOwnerMember._id.toString() } ,
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN }
  );

  memberToRemove = await User.create({
    name: "member to remove",
    email: `memberToRemove-${Date.now()}@example.com`,
    password: "password123"
  });

  group = await Group.create({
    name: "non-owner member cannot remove member group",
    owner: owner._id,
    members: [
      { user: owner._id, role: "owner" },
      { user: nonOwnerMember._id, role: "member" },
      { user: memberToRemove._id, role: "member"}
    ]
  });

  const response = await request(app)
    .delete(`/api/v1/groups/${group._id}/members/${memberToRemove._id}`)
    .set("Authorization" , `Bearer ${nonOwnerMemberToken}`);


  assert.equal(response.statusCode, 403);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, "Only the group owner can remove members.");

  const savedGroup = await Group.findById(group._id);

  assert.equal(
    savedGroup.members.some( (member) => member.user.equals(memberToRemove._id) 
  ) , 
  true );
    
} finally {
   if (group?._id) {
      await Group.findByIdAndDelete(group._id);
    }

    if (memberToRemove?._id) {
      await User.findByIdAndDelete(memberToRemove._id);
    }

    if (nonOwnerMember?._id) {
      await User.findByIdAndDelete(nonOwnerMember._id);
    }

    if (owner?._id) {
      await User.findByIdAndDelete(owner._id);
    }
  }
}

);
test("group: owner cannot add the same user twice", async() => {
  let owner;
  let userToAdd;
  let group;

  // Arrange
  try{
    owner = await User.create({
      name: "Duplicate Test Owner",
      email: `duplicate-owner-${Date.now()}@example.com`,
      password: "password123"
    });

    const ownerToken = jwt.sign(
      { userId: owner._id.toString() },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    userToAdd = await User.create({
      name: "Duplicate Test Member",
      email: `duplicate-member-${Date.now()}@example.com`,
      password: "password123"
    });

    group = await Group.create({
      name: "Duplicate Member Group",
      owner: owner._id,
      members: [
        {
          user: owner._id,
          role: "owner",
        },
      ],
    });

  //Act

  const firstRespond = await request(app)
    .post(`/api/v1/groups/${group._id}/members`)
    .set("Authorization", `Bearer ${ownerToken}`)
    .send({ userId: userToAdd._id.toString() });

    assert.equal(firstRespond.statusCode, 201);


  const secondRespond = await request(app)
    .post(`/api/v1/groups/${group._id}/members`)
    .set("Authorization" , `Bearer ${ownerToken}`)
    .send({ userId: userToAdd._id.toString() } )

    assert.equal(secondRespond.statusCode, 409);
    assert.equal(secondRespond.body.success, false);
    assert.equal(
      secondRespond.body.message,
      "User is already a member of this group."
    );

    const savedGroup = await Group.findById(group._id);

    assert.equal(savedGroup.members.length, 2);

    assert.equal(
      savedGroup.members.filter((member) =>
        member.user.equals(userToAdd._id)
        ).length,
        1
    );

  } finally {
    if (group?._id) {
      await Group.findByIdAndDelete(group._id);
    }

    if (userToAdd?._id) {
      await User.findByIdAndDelete(userToAdd._id);
    }

    if (owner?._id) {
      await User.findByIdAndDelete(owner._id);
    }
}
});

test("group: owner cannot remove a user who is not a member", async () => {
  let owner;
  let userToRemove;
  let member;
  let group;

  try {
    owner = await User.create({
       name: "owner",
       email: `owner-${Date.now()}@example.com`,
       password: "password123",
    });

    const ownerToken = jwt.sign(
      {userId : owner._id.toString()},
      process.env.JWT_SECRET,
      {expiresIn: process.env.JWT_EXPIRES_IN }
    );

      member = await User.create({
       name: "member",
       email: `member-${Date.now()}@example.com`,
       password: "password123",
    });

    userToRemove = await User.create({
       name: "userToRemove",
       email: `userToRemove-${Date.now()}@example.com`,
       password: "password123"
    });

    group = await Group.create({
      name: "owner cannot remove non-member group",
      owner: owner._id,
      members: [
        { user: owner._id , role: "owner"},
        { user: member._id , role: "member"},
      ]
    });

    const response = await request(app)
    .delete(`/api/v1/groups/${group._id}/members/${userToRemove._id}`)
    .set("Authorization" , `Bearer ${ownerToken}`);

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, "Member not found in group.");


    const savedGroup = await Group.findById(group._id);

    assert.equal(savedGroup.members.length, 2);
    assert.equal(savedGroup.members.some(
      (member) => member.user.equals(owner._id)),
    true
    );
    assert.equal(savedGroup.members.some(
      (m) => m.user.equals(member._id)),
    true
    );

  } finally {
     if (group?._id) {
      await Group.findByIdAndDelete(group._id);
    }

    if (userToRemove?._id) {
      await User.findByIdAndDelete(userToRemove._id);
    }

    if (member?._id) {
      await User.findByIdAndDelete(member._id);
    }

    if (owner?._id) {
      await User.findByIdAndDelete(owner._id);
    }
  }

});

test("group: owner cannot add non-user", async() => {

//arrange
let owner;
let fakeId;
let group;

try {
  owner = await User.create({
    name: "nonuser test owner",
    email: `nonuser-owner-${Date.now()}@example.com`,
    password: "password123"
  });

  const ownerToken = jwt.sign(
    { userId: owner._id.toString() },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN}
  );
  
  fakeId = new mongoose.Types.ObjectId();

  group = await Group.create({
    name: "owner adding non-user group",
    owner: owner._id,
    members: [
       {
          user: owner._id,
          role: "owner",
        },
    ],
  }
  );

//Act
const response = await request(app)
  .post(`/api/v1/groups/${group._id}/members`)
  .set("Authorization", `Bearer ${ownerToken}`)
  .send( { userId : fakeId.toString() } );


// assert 
assert.equal(response.statusCode, 404);
assert.equal(response.body.success, false);
assert.equal(response.body.message, "User not found.");

const groupAfter = await Group.findById(group._id);
assert.equal(groupAfter.members.length, 1);

} finally {
  if (group?._id) {
      await Group.findByIdAndDelete(group._id);
    }

    if (owner?._id) {
      await User.findByIdAndDelete(owner._id);           
    }
}

});

test("group: owner can delete a member", async() => {
  let group;
  let owner;
  let member;

  try {
    owner = await User.create({
      name: "group owner",
      email: `group-owner-${Date.now()}@example.com`,
      password: "password123"
    });

    const ownerToken = jwt.sign(
      { userId: owner._id.toString()},
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    member = await User.create({
      name: "group member",
      email: `group-member-${Date.now()}@example.com`,
      password: "password123"
    });

    group = await Group.create({
      name: "owner delete a member group",
      owner: owner._id,
      members: [
        {
          user: owner._id,
          role: "owner",
        },
        {
          user: member._id,
          role: "member",
        }
      ]
    });

    const response = await request(app)
      .delete(`/api/v1/groups/${group._id}/members/${member._id}`)
      .set("Authorization" , `Bearer ${ownerToken}`);


    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    
    const savedGroup = await Group.findById(group._id);
    
    assert.equal(savedGroup.members.length, 1);
    assert.equal(
       savedGroup.members.some((groupMember) => 
      groupMember.user.equals(member._id)  
    ),
    false
    );

  } finally{
    if (group?._id) {
      await Group.findByIdAndDelete(group._id);
    }

    if (owner?._id) {
      await User.findByIdAndDelete(owner._id);           
    }

    if (member?._id) {
      await User.findByIdAndDelete(member._id);           
    }
  }

});

test("group: owner cannot be removed" , async() => {
  let group;
  let owner;

  try {

    owner = await User.create({
      name: "group-owner",
      email: `group-owner-${Date.now()}@example.com`,
      password: "password123"
    });

    const ownerToken = jwt.sign(
      {userId: owner._id.toString() },
      process.env.JWT_SECRET,
      {expiresIn: process.env.JWT_EXPIRES_IN}
    );

    group = await Group.create({
      name: "owner cannot be removed group",
      owner: owner._id,
      members: [
        {
          user: owner._id,
          role: "owner"
        },
      ]
    });

    const response = await request(app)
      .delete(`/api/v1/groups/${group._id}/members/${owner._id}`)
      .set("Authorization" , `Bearer ${ownerToken}`);

    assert.equal(response.statusCode, 403);
    assert.equal(response.body.success, false)
    assert.equal(response.body.message, "Owner cannot be removed from the group.");

    const savedGroup = await Group.findById(group._id);

    assert.equal(savedGroup.members.some((member) => member.user.equals(owner._id)), true);

  } finally {
    if (group?._id) {
      await Group.findByIdAndDelete(group._id);
    }

    if (owner?._id) {
      await User.findByIdAndDelete(owner._id);           
    }
  }
});

after(async () => {
  if (memberUser?._id) {
    await User.findByIdAndDelete(memberUser._id);
  }
  if (createdGroup?._id) {
    await Group.findByIdAndDelete(createdGroup._id);
  }

  if (nonMemberUser?._id) {
    await User.findByIdAndDelete(nonMemberUser._id);
  }

  if (testUser?._id) {
    await User.findByIdAndDelete(testUser._id);
  }

  await mongoose.disconnect();
});

