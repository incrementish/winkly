import { GetObjectCommand } from '@aws-sdk/client-s3'
import { APIError, type Endpoint, type PayloadRequest } from 'payload'
import { z } from 'zod'
import { galleryObjectKey } from '../../../shared/profilePhotos.mjs'
import { profilePhotoStorage } from '../../../shared/profilePhotoStorage.mjs'
import { env } from './env'

const bodySchema = z.object({
  collection: z.enum(['profile-galleries', 'staff-profiles']),
  id: z.union([z.string(), z.number().int().positive()]),
  image: z.string().min(1),
})

export const galleryModerationEndpoint: Endpoint = {
  path: '/gallery-moderation',
  method: 'post',
  handler: async (req) => {
    if (req.user?.role !== 'super-admin')
      return Response.json({ error: 'forbidden' }, { status: 403 })
    try {
      if (!req.json) throw new APIError('Invalid request.', 400)
      const body = bodySchema.parse(await req.json())
      const collection = body.collection
      const gallery = await req.payload.findByID({
        collection,
        id: body.id,
        depth: 0,
        req,
        disableErrors: true,
      })
      if (!gallery) throw new APIError('Gallery not found.', 404)
      const field = collection === 'profile-galleries' ? 'images' : 'gallery'
      const galleryRecord = gallery as unknown as Record<string, unknown>
      const images = Array.isArray(galleryRecord[field]) ? galleryRecord[field] : []
      if (!images.includes(body.image)) throw new APIError('Image not found in gallery.', 404)
      const remaining = images.filter((image: unknown) => image !== body.image)
      if (collection === 'profile-galleries') {
        await req.payload.update({
          collection,
          id: body.id,
          data: { images: remaining, revision: crypto.randomUUID() },
          req,
        })
      } else {
        await req.payload.update({
          collection,
          id: body.id,
          data: { gallery: remaining, galleryRevision: crypto.randomUUID() },
          req,
        })
      }
      return Response.json({ images: remaining })
    } catch (error) {
      if (error instanceof APIError) {
        return Response.json({ error: error.message }, { status: error.status })
      }
      return Response.json({ error: 'invalid_gallery_request' }, { status: 400 })
    }
  },
}

export const galleryImageEndpoint: Endpoint = {
  path: '/gallery-image/:name',
  method: 'get',
  handler: async (req) => {
    if (req.user?.role !== 'super-admin')
      return Response.json({ error: 'forbidden' }, { status: 403 })
    const name = (req as PayloadRequest & { routeParams?: { name?: string } }).routeParams?.name
    if (!name || !/^[a-f0-9]{32}$/.test(name))
      return Response.json({ error: 'not_found' }, { status: 404 })
    const storage = profilePhotoStorage(env)
    if (!storage) return Response.json({ error: 'not_available' }, { status: 404 })
    const thumbnail = Boolean(req.url && new URL(req.url).searchParams.get('size') === 'thumbnail')
    try {
      const result = await storage.client.send(
        new GetObjectCommand({
          Bucket: storage.bucket,
          Key: galleryObjectKey(`r2:${name}`, thumbnail),
        }),
      )
      if (!result.Body) return Response.json({ error: 'not_found' }, { status: 404 })
      const body =
        'transformToWebStream' in result.Body ? result.Body.transformToWebStream() : result.Body
      return new Response(body as ReadableStream, {
        headers: {
          'Content-Type': result.ContentType || 'image/webp',
          'Cache-Control': 'private, max-age=60',
        },
      })
    } catch {
      return Response.json({ error: 'not_found' }, { status: 404 })
    }
  },
}
