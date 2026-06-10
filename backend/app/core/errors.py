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

# Live sessions. Starting a session requires owning the quiz; joining by code
# is public, so an unknown code collapses to a single not_found.
SESSION_NOT_FOUND = "session.not_found"
# The quiz to host doesn't exist or isn't owned by the caller (mirrors the
# quiz not_found-for-not-owned convention).
SESSION_QUIZ_NOT_FOUND = "session.quiz_not_found"
# Can't host a quiz that has no slides to play.
SESSION_EMPTY_QUIZ = "session.empty_quiz"
# The session is over; it can't be joined or acted on anymore.
SESSION_ENDED = "session.ended"
