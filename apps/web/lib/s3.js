import { S3Client } from '@aws-sdk/client-s3'

export const BUCKET = 'hackclub-scrapbook'
export const EXPORT_BUCKET = 'hackclub-scrapbook-exports'

const s3 = new S3Client({
  region: 'auto',
  endpoint: 'https://65928e7e7265894b499567219490de12.r2.cloudflarestorage.com',
  // presigned uploads fail otherwise: the sdk signs the checksum of an empty body
  requestChecksumCalculation: 'WHEN_REQUIRED',
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY
  }
})

export default s3
