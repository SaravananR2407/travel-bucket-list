//TRAVELBUCKETLISTHANDLER

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  ScanCommand,
  GetCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "crypto";

const client = new DynamoDBClient({ region: "ap-southeast-1" });
const db = DynamoDBDocumentClient.from(client);
const TABLE = "TravelDestinations";
const FAV_TABLE = "UserFavourites";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Content-Type": "application/json",
};

const res = (statusCode, body) => ({
  statusCode,
  headers,
  body: JSON.stringify(body),
});

const getUserEmail = (event) => {
  if (event.requestContext?.authorizer?.claims?.email) {
    return event.requestContext.authorizer.claims.email;
  }
  return event.headers["x-user-email"] || null;
};

export const handler = async (event) => {
  const method = event.httpMethod;
  const path = event.path || "";
  const params = event.queryStringParameters || {};
  const userEmail = getUserEmail(event);

  console.log(`${method} ${path} - user: ${userEmail}`);

  if (method === "OPTIONS") return res(200, {});

  try {
    // ----- GET MY DESTINATIONS (personal list) -----
    if (method === "GET" && path === "/mylist") {
      if (!userEmail) return res(401, { message: "Unauthorized" });
      const data = await db.send(new QueryCommand({
        TableName: TABLE,
        IndexName: "UserIdIndex",
        KeyConditionExpression: "userId = :uid",
        ExpressionAttributeValues: { ":uid": userEmail }
      }));
      let items = data.Items || [];
      items.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
      return res(200, items);
    }

    // ----- GET PUBLIC FEED (other users' destinations) -----
    if (method === "GET" && path === "/destinations" && params.type === "public") {
      const data = await db.send(new ScanCommand({ TableName: TABLE }));
      let items = data.Items || [];
      if (userEmail) {
        items = items.filter(i => i.userId !== userEmail);
      }
      items.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
      return res(200, items);
    }

    // ----- GET ALL DESTINATIONS (fallback, for compatibility) -----
    if (method === "GET" && path === "/destinations" && !params.type) {
      const data = await db.send(new ScanCommand({ TableName: TABLE }));
      let items = data.Items || [];
      items.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
      return res(200, items);
    }

    // ----- GET SINGLE DESTINATION -----
    if (method === "GET" && path.startsWith("/destinations/") && path !== "/destinations") {
      const id = path.split("/").pop();
      const data = await db.send(new GetCommand({ TableName: TABLE, Key: { destinationId: id } }));
      if (!data.Item) return res(404, { message: "Not found" });
      return res(200, data.Item);
    }

    // ----- CREATE NEW DESTINATION -----
    if (method === "POST" && path === "/destinations") {
      if (!userEmail) return res(401, { message: "Unauthorized" });
      const body = JSON.parse(event.body || "{}");
      if (!body.name || !body.country) {
        return res(400, { message: "Name and country are required" });
      }
      const item = {
        destinationId: randomUUID(),
        userId: userEmail,
        name: body.name,
        country: body.country,
        description: body.description || "",
        photoUrl: body.photoUrl || "",
        status: body.status || "Not Visited",
        createdAt: new Date().toISOString(),
      };
      await db.send(new PutCommand({ TableName: TABLE, Item: item }));
      return res(201, item);
    }

    // ----- COPY (Add to my list) -----
    if (method === "POST" && path.startsWith("/destinations/copy/")) {
      if (!userEmail) return res(401, { message: "Unauthorized" });
      const originalId = path.split("/").pop();
      const original = await db.send(new GetCommand({ TableName: TABLE, Key: { destinationId: originalId } }));
      if (!original.Item) return res(404, { message: "Original not found" });
      if (original.Item.userId === userEmail) {
        return res(400, { message: "You cannot copy your own destination" });
      }
      // Check if already copied
      const existing = await db.send(new QueryCommand({
        TableName: TABLE,
        IndexName: "UserIdIndex",
        KeyConditionExpression: "userId = :uid",
        FilterExpression: "originalId = :oid",
        ExpressionAttributeValues: { ":uid": userEmail, ":oid": originalId }
      }));
      if (existing.Items && existing.Items.length > 0) {
        return res(400, { message: "Already in your list" });
      }
      const copyItem = {
        destinationId: randomUUID(),
        userId: userEmail,
        name: original.Item.name,
        country: original.Item.country,
        description: original.Item.description,
        photoUrl: original.Item.photoUrl,
        status: "Not Visited",
        createdAt: new Date().toISOString(),
        originalId: originalId,
      };
      await db.send(new PutCommand({ TableName: TABLE, Item: copyItem }));
      return res(201, copyItem);
    }

    // ----- UPDATE (owner only) -----
    if (method === "PUT" && path.startsWith("/destinations/") && path !== "/destinations") {
      const id = path.split("/").pop();
      if (!userEmail) return res(401, { message: "Unauthorized" });
      const existing = await db.send(new GetCommand({ TableName: TABLE, Key: { destinationId: id } }));
      if (!existing.Item) return res(404, { message: "Not found" });
      if (existing.Item.userId !== userEmail) {
        return res(403, { message: "You can only edit your own destinations" });
      }
      const body = JSON.parse(event.body || "{}");
      await db.send(new UpdateCommand({
        TableName: TABLE,
        Key: { destinationId: id },
        UpdateExpression: "SET #n = :name, country = :country, description = :desc, photoUrl = :photo, #s = :status",
        ExpressionAttributeNames: { "#n": "name", "#s": "status" },
        ExpressionAttributeValues: {
          ":name": body.name || existing.Item.name,
          ":country": body.country || existing.Item.country,
          ":desc": body.description ?? existing.Item.description,
          ":photo": body.photoUrl ?? existing.Item.photoUrl,
          ":status": body.status || existing.Item.status,
        },
      }));
      return res(200, { message: "Updated" });
    }

    // ----- DELETE (owner only) -----
    if (method === "DELETE" && path.startsWith("/destinations/") && path !== "/destinations") {
      const id = path.split("/").pop();
      if (!userEmail) return res(401, { message: "Unauthorized" });
      const existing = await db.send(new GetCommand({ TableName: TABLE, Key: { destinationId: id } }));
      if (!existing.Item) return res(404, { message: "Not found" });
      if (existing.Item.userId !== userEmail) {
        return res(403, { message: "You can only delete your own destinations" });
      }
      await db.send(new DeleteCommand({ TableName: TABLE, Key: { destinationId: id } }));
      return res(200, { message: "Deleted" });
    }

    // ----- FAVOURITES -----
    if (method === "GET" && path === "/favourites") {
      if (!userEmail) return res(401, { message: "Unauthorized" });
      const data = await db.send(new QueryCommand({
        TableName: FAV_TABLE,
        KeyConditionExpression: "userId = :uid",
        ExpressionAttributeValues: { ":uid": userEmail }
      }));
      return res(200, (data.Items || []).map(f => f.destinationId));
    }

    if (method === "PUT" && path.startsWith("/favourites/")) {
      if (!userEmail) return res(401, { message: "Unauthorized" });
      const destId = path.split("/").pop();
      await db.send(new PutCommand({
        TableName: FAV_TABLE,
        Item: { userId: userEmail, destinationId: destId }
      }));
      return res(200, { message: "Favourited" });
    }

    if (method === "DELETE" && path.startsWith("/favourites/")) {
      if (!userEmail) return res(401, { message: "Unauthorized" });
      const destId = path.split("/").pop();
      await db.send(new DeleteCommand({
        TableName: FAV_TABLE,
        Key: { userId: userEmail, destinationId: destId }
      }));
      return res(200, { message: "Removed" });
    }

    return res(404, { message: "Route not found" });
  } catch (err) {
    console.error(err);
    return res(500, { message: err.message });
  }
};