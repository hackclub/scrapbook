import { S3Client } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";

const s3 = new S3Client({
  region: "auto",
  endpoint: "https://65928e7e7265894b499567219490de12.r2.cloudflarestorage.com",
  requestChecksumCalculation: "WHEN_REQUIRED",
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

export const uploadFile = async (key, body, contentType) => {
  await new Upload({
    client: s3,
    params: {
      Bucket: "hackclub-scrapbook",
      Key: key,
      Body: body,
      ContentType: contentType,
    },
  }).done();
  return `https://scrapbook.hackclub-assets.com/${encodeURIComponent(key)}`;
};
