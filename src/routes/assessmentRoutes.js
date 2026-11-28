import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import express from 'express'
import multer from 'multer'
import authMiddleware from '../middleware/authMiddleware.js'
import { requireRole } from '../middleware/roleMiddleware.js'
import { getMyAssessments, getPrivatePhoto, markAssessmentIntroductionSeen, saveStage, uploadPhoto } from '../controllers/assessmentController.js'
import { objectStorageConfigured } from '../services/objectStorageService.js'
const router = express.Router()
const uploadDir = path.resolve(process.env.ASSESSMENT_UPLOAD_DIR || 'private_uploads/assessments')
fs.mkdirSync(uploadDir, { recursive: true })
const storage = objectStorageConfigured()
  ? multer.memoryStorage()
  : multer.diskStorage({ destination: uploadDir, filename: (_req, file, done) => done(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`) })
const allowedPhotoTypes = ['image/jpeg', 'image/png', 'image/webp']
const upload = multer({
  storage,
  limits: { fileSize: Number(process.env.ASSESSMENT_PHOTO_MAX_BYTES || 12 * 1024 * 1024), files: 1 },
  fileFilter: (_req, file, done) => allowedPhotoTypes.includes(file.mimetype)
    ? done(null, true)
    : done(new Error('Formato incompatível. Envie uma foto JPG, PNG ou WebP.'))
})
const receiveAssessmentPhoto = (req, res, next) => upload.single('photo')(req, res, (error) => {
  if (!error) return next()
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'A foto é muito grande. O limite é 12 MB.' })
  return res.status(400).json({ error: error.message || 'Não foi possível receber a foto.' })
})
router.use(authMiddleware)
router.get('/', requireRole('STUDENT'), getMyAssessments)
router.patch('/introduction-seen', requireRole('STUDENT'), markAssessmentIntroductionSeen)
router.patch('/:cycleId/stages/:stage', requireRole('STUDENT'), saveStage)
router.post('/:cycleId/photos/:view', requireRole('STUDENT'), receiveAssessmentPhoto, uploadPhoto)
router.get('/photos/:photoId', requireRole('STUDENT', 'ADMIN'), getPrivatePhoto)
export default router
