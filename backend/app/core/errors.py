"""Stable, machine-readable error codes returned in `HTTPException.detail`.

The frontend resolves these to localized strings — never put user-facing
English text in `detail`. See CLAUDE.md → Localization.
"""

AUTH_EMAIL_TAKEN = "auth.email_taken"
AUTH_INVALID_CREDENTIALS = "auth.invalid_credentials"
AUTH_INVALID_TOKEN = "auth.invalid_token"
AUTH_EXPIRED_TOKEN = "auth.expired_token"
AUTH_USER_NOT_FOUND = "auth.user_not_found"
AUTH_NOT_AUTHENTICATED = "auth.not_authenticated"

# Quizzes intentionally collapse "exists but you don't own it" into not_found
# so the API doesn't leak the existence of other users' quiz IDs.
QUIZ_NOT_FOUND = "quiz.not_found"

# Media follows the same not_found-for-not-owned convention as quizzes.
MEDIA_FOLDER_NOT_FOUND = "media.folder_not_found"
MEDIA_ASSET_NOT_FOUND = "media.asset_not_found"
# A folder can't be its own ancestor (would create a cycle in the tree).
MEDIA_FOLDER_CYCLE = "media.folder_cycle"
MEDIA_UNSUPPORTED_TYPE = "media.unsupported_type"
MEDIA_FILE_TOO_LARGE = "media.file_too_large"
MEDIA_EMPTY_FILE = "media.empty_file"
