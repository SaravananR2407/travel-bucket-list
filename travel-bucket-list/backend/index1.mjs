//TRAVELUPLOADHANDLER(index.mjs)

import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";

const s3 = new S3Client({ region: "ap-southeast-1" });
const BUCKET = "travel-bucket-list-photos";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Api-Key,x-api-key",
  "Access-Control-Allow-Methods": "POST,OPTIONS,PUT",
  "Content-Type": "application/json",
};

export const handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }
  try {
    const body = JSON.parse(event.body || "{}");
    const fileType = body.fileType || "image/jpeg";
    const ext = fileType.split("/")[1] || "jpg";
    const key = `photos/${randomUUID()}.${ext}`;

    const command = new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      ContentType: fileType,
    });

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 3600 });
    const photoUrl = `https://${BUCKET}.s3.ap-southeast-1.amazonaws.com/${key}`;

    console.log("Generated URL for:", key);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ uploadUrl, photoUrl }),
    };
  } catch (err) {
    console.error("Upload error:", err);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ message: err.message }),
    };
  }
};