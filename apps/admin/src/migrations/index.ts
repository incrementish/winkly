import * as migration_20261003_213905_initial from './20261003_213905_initial'
import * as migration_20261004_073831_add_room_slow_mode from './20261004_073831_add_room_slow_mode'
import * as migration_20261004_081000_add_moderator_role from './20261004_081000_add_moderator_role'
import * as migration_20261012_180801_add_reports from './20261012_180801_add_reports'
import * as migration_20261012_190502_add_legal from './20261012_190502_add_legal'
import * as migration_20261013_052004_add_users from './20261013_052004_add_users'
import * as migration_20261013_135258_add_user_display_name_picture from './20261013_135258_add_user_display_name_picture'
import * as migration_20261013_144731_localize_room_text from './20261013_144731_localize_room_text'
import * as migration_20261018_201837_add_user_name_claims from './20261018_201837_add_user_name_claims'
import * as migration_20261019_174937_add_user_password from './20261019_174937_add_user_password'
import * as migration_20261022_145536_add_user_birth_date from './20261022_145536_add_user_birth_date'
import * as migration_20261023_144212_add_notification_preferences from './20261023_144212_add_notification_preferences'
import * as migration_20261024_131639_add_roadmap_releases from './20261024_131639_add_roadmap_releases'
import * as migration_20261024_155419_allow_duplicate_display_names from './20261024_155419_allow_duplicate_display_names'
import * as migration_20261024_162032_add_display_name_cooldown from './20261024_162032_add_display_name_cooldown'
import * as migration_20261024_202458_retire_website_collections from './20261024_202458_retire_website_collections'
import * as migration_20261025_085036_add_sidebar_preference from './20261025_085036_add_sidebar_preference'
import * as migration_20261025_091035_add_staff_profiles_and_providers from './20261025_091035_add_staff_profiles_and_providers'
import * as migration_20261025_100413_add_member_provider_links from './20261025_100413_add_member_provider_links'
import * as migration_20261129_223550_add_profile_photos from './20261129_223550_add_profile_photos'
import * as migration_20261130_215157_add_staff_profile_photos from './20261130_215157_add_staff_profile_photos'
import * as migration_20261201_200000_update_legal_contact_email from './20261201_200000_update_legal_contact_email'
import * as migration_20261202_174309_member_features from './20261202_174309_member_features'
import * as migration_20261202_211019_remove_member_follows from './20261202_211019_remove_member_follows'
import * as migration_20261202_231353_report_explanations from './20261202_231353_report_explanations'
import * as migration_20261203_214934_member_favorites from './20261203_214934_member_favorites'
import * as migration_20261205_161735_member_message_reactions from './20261205_161735_member_message_reactions'
import * as migration_20261205_221234_member_introduction_reactions from './20261205_221234_member_introduction_reactions'
import * as migration_20261206_232600_private_chat_list from './20261206_232600_private_chat_list'
import * as migration_20261207_073013_person_reports from './20261207_073013_person_reports'
import * as migration_20261207_210000_person_reports_retention from './20261207_210000_person_reports_retention'
import * as migration_20261210_190000_introduction_read from './20261210_190000_introduction_read'
import * as migration_20261213_215703_member_conversation_events from './20261213_215703_member_conversation_events'
import * as migration_20261213_232305_unified_person_reports from './20261213_232305_unified_person_reports'
import * as migration_20261226_123233_add_room_categories from './20261226_123233_add_room_categories'
import * as migration_20261226_170000_message_retention from './20261226_170000_message_retention'
import * as migration_20261227_005747_declined_request_retry from './20261227_005747_declined_request_retry'
import * as migration_20261227_170533_add_paused_sidebar from './20261227_170533_add_paused_sidebar'
import * as migration_20261228_000000_profile_details from './20261228_000000_profile_details'
import * as migration_20261228_010000_staff_profiles from './20261228_010000_staff_profiles'
import * as migration_20261228_114429_room_directory_order from './20261228_114429_room_directory_order'
import * as migration_20261229_220000_german_room_text from './20261229_220000_german_room_text'
import * as migration_20261230_153930_room_category_order from './20261230_153930_room_category_order'
import * as migration_20261230_173816_add_private_report_reporter_tag from './20261230_173816_add_private_report_reporter_tag'
import * as migration_20261230_203123_member_bans from './20261230_203123_member_bans'
import * as migration_20270101_123744_moderation_workspace from './20270101_123744_moderation_workspace'

export const migrations = [
  {
    up: migration_20261003_213905_initial.up,
    down: migration_20261003_213905_initial.down,
    name: '20261003_213905_initial',
  },
  {
    up: migration_20261004_073831_add_room_slow_mode.up,
    down: migration_20261004_073831_add_room_slow_mode.down,
    name: '20261004_073831_add_room_slow_mode',
  },
  {
    up: migration_20261004_081000_add_moderator_role.up,
    down: migration_20261004_081000_add_moderator_role.down,
    name: '20261004_081000_add_moderator_role',
  },
  {
    up: migration_20261012_180801_add_reports.up,
    down: migration_20261012_180801_add_reports.down,
    name: '20261012_180801_add_reports',
  },
  {
    up: migration_20261012_190502_add_legal.up,
    down: migration_20261012_190502_add_legal.down,
    name: '20261012_190502_add_legal',
  },
  {
    up: migration_20261013_052004_add_users.up,
    down: migration_20261013_052004_add_users.down,
    name: '20261013_052004_add_users',
  },
  {
    up: migration_20261013_135258_add_user_display_name_picture.up,
    down: migration_20261013_135258_add_user_display_name_picture.down,
    name: '20261013_135258_add_user_display_name_picture',
  },
  {
    up: migration_20261013_144731_localize_room_text.up,
    down: migration_20261013_144731_localize_room_text.down,
    name: '20261013_144731_localize_room_text',
  },
  {
    up: migration_20261018_201837_add_user_name_claims.up,
    down: migration_20261018_201837_add_user_name_claims.down,
    name: '20261018_201837_add_user_name_claims',
  },
  {
    up: migration_20261019_174937_add_user_password.up,
    down: migration_20261019_174937_add_user_password.down,
    name: '20261019_174937_add_user_password',
  },
  {
    up: migration_20261022_145536_add_user_birth_date.up,
    down: migration_20261022_145536_add_user_birth_date.down,
    name: '20261022_145536_add_user_birth_date',
  },
  {
    up: migration_20261023_144212_add_notification_preferences.up,
    down: migration_20261023_144212_add_notification_preferences.down,
    name: '20261023_144212_add_notification_preferences',
  },
  {
    up: migration_20261024_131639_add_roadmap_releases.up,
    down: migration_20261024_131639_add_roadmap_releases.down,
    name: '20261024_131639_add_roadmap_releases',
  },
  {
    up: migration_20261024_155419_allow_duplicate_display_names.up,
    down: migration_20261024_155419_allow_duplicate_display_names.down,
    name: '20261024_155419_allow_duplicate_display_names',
  },
  {
    up: migration_20261024_162032_add_display_name_cooldown.up,
    down: migration_20261024_162032_add_display_name_cooldown.down,
    name: '20261024_162032_add_display_name_cooldown',
  },
  {
    up: migration_20261024_202458_retire_website_collections.up,
    down: migration_20261024_202458_retire_website_collections.down,
    name: '20261024_202458_retire_website_collections',
  },
  {
    up: migration_20261025_085036_add_sidebar_preference.up,
    down: migration_20261025_085036_add_sidebar_preference.down,
    name: '20261025_085036_add_sidebar_preference',
  },
  {
    up: migration_20261025_091035_add_staff_profiles_and_providers.up,
    down: migration_20261025_091035_add_staff_profiles_and_providers.down,
    name: '20261025_091035_add_staff_profiles_and_providers',
  },
  {
    up: migration_20261025_100413_add_member_provider_links.up,
    down: migration_20261025_100413_add_member_provider_links.down,
    name: '20261025_100413_add_member_provider_links',
  },
  {
    up: migration_20261129_223550_add_profile_photos.up,
    down: migration_20261129_223550_add_profile_photos.down,
    name: '20261129_223550_add_profile_photos',
  },
  {
    up: migration_20261130_215157_add_staff_profile_photos.up,
    down: migration_20261130_215157_add_staff_profile_photos.down,
    name: '20261130_215157_add_staff_profile_photos',
  },
  {
    up: migration_20261201_200000_update_legal_contact_email.up,
    down: migration_20261201_200000_update_legal_contact_email.down,
    name: '20261201_200000_update_legal_contact_email',
  },
  {
    up: migration_20261202_174309_member_features.up,
    down: migration_20261202_174309_member_features.down,
    name: '20261202_174309_member_features',
  },
  {
    up: migration_20261202_211019_remove_member_follows.up,
    down: migration_20261202_211019_remove_member_follows.down,
    name: '20261202_211019_remove_member_follows',
  },
  {
    up: migration_20261202_231353_report_explanations.up,
    down: migration_20261202_231353_report_explanations.down,
    name: '20261202_231353_report_explanations',
  },
  {
    up: migration_20261203_214934_member_favorites.up,
    down: migration_20261203_214934_member_favorites.down,
    name: '20261203_214934_member_favorites',
  },
  {
    up: migration_20261205_161735_member_message_reactions.up,
    down: migration_20261205_161735_member_message_reactions.down,
    name: '20261205_161735_member_message_reactions',
  },
  {
    up: migration_20261205_221234_member_introduction_reactions.up,
    down: migration_20261205_221234_member_introduction_reactions.down,
    name: '20261205_221234_member_introduction_reactions',
  },
  {
    up: migration_20261206_232600_private_chat_list.up,
    down: migration_20261206_232600_private_chat_list.down,
    name: '20261206_232600_private_chat_list',
  },
  {
    up: migration_20261207_073013_person_reports.up,
    down: migration_20261207_073013_person_reports.down,
    name: '20261207_073013_person_reports',
  },
  {
    up: migration_20261207_210000_person_reports_retention.up,
    down: migration_20261207_210000_person_reports_retention.down,
    name: '20261207_210000_person_reports_retention',
  },
  {
    up: migration_20261210_190000_introduction_read.up,
    down: migration_20261210_190000_introduction_read.down,
    name: '20261210_190000_introduction_read',
  },
  {
    up: migration_20261213_215703_member_conversation_events.up,
    down: migration_20261213_215703_member_conversation_events.down,
    name: '20261213_215703_member_conversation_events',
  },
  {
    up: migration_20261213_232305_unified_person_reports.up,
    down: migration_20261213_232305_unified_person_reports.down,
    name: '20261213_232305_unified_person_reports',
  },
  {
    up: migration_20261226_123233_add_room_categories.up,
    down: migration_20261226_123233_add_room_categories.down,
    name: '20261226_123233_add_room_categories',
  },
  {
    up: migration_20261226_170000_message_retention.up,
    down: migration_20261226_170000_message_retention.down,
    name: '20261226_170000_message_retention',
  },
  {
    up: migration_20261227_005747_declined_request_retry.up,
    down: migration_20261227_005747_declined_request_retry.down,
    name: '20261227_005747_declined_request_retry',
  },
  {
    up: migration_20261227_170533_add_paused_sidebar.up,
    down: migration_20261227_170533_add_paused_sidebar.down,
    name: '20261227_170533_add_paused_sidebar',
  },
  {
    up: migration_20261228_000000_profile_details.up,
    down: migration_20261228_000000_profile_details.down,
    name: '20261228_000000_profile_details',
  },
  {
    up: migration_20261228_010000_staff_profiles.up,
    down: migration_20261228_010000_staff_profiles.down,
    name: '20261228_010000_staff_profiles',
  },
  {
    up: migration_20261228_114429_room_directory_order.up,
    down: migration_20261228_114429_room_directory_order.down,
    name: '20261228_114429_room_directory_order',
  },
  {
    up: migration_20261229_220000_german_room_text.up,
    down: migration_20261229_220000_german_room_text.down,
    name: '20261229_220000_german_room_text',
  },
  {
    up: migration_20261230_153930_room_category_order.up,
    down: migration_20261230_153930_room_category_order.down,
    name: '20261230_153930_room_category_order',
  },
  {
    up: migration_20261230_173816_add_private_report_reporter_tag.up,
    down: migration_20261230_173816_add_private_report_reporter_tag.down,
    name: '20261230_173816_add_private_report_reporter_tag',
  },
  {
    up: migration_20261230_203123_member_bans.up,
    down: migration_20261230_203123_member_bans.down,
    name: '20261230_203123_member_bans',
  },
  {
    up: migration_20270101_123744_moderation_workspace.up,
    down: migration_20270101_123744_moderation_workspace.down,
    name: '20270101_123744_moderation_workspace',
  },
]
