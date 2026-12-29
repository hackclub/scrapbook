import { S3Client } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";

export const BUCKET = "hackclub-scrapbook";
// has to stay private, exports contain email addresses
export const EXPORT_BUCKET = "hackclub-scrapbook-exports";
export const PUBLIC_URL = "https://scrapbook.hackclub-assets.com/";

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
      Bucket: BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
    },
  }).done();
  return PUBLIC_URL + key.split("/").map(encodeURIComponent).join("/");
};

export default s3;
