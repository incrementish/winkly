import type { FieldServerComponent } from 'payload'
import { env } from '../env'
import { UserPictureControl } from './UserPictureControl'
import { pictureChoices } from './pictureChoices'

export const UserPicture: FieldServerComponent = ({ id }) => (
  <UserPictureControl
    id={id}
    path="picture"
    photoApiUrl={env.PROFILE_PHOTOS_API_URL}
    initialOptions={pictureChoices()}
  />
)
