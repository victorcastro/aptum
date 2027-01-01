from collections.abc import Callable

from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from sqlalchemy.orm import Session

from aptum_api.ai.schemas import AiModelsRead
from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.modules.ai_settings.schemas import (
    AiModelsRequest,
    AiSettingsRead,
    AiSettingsUpdate,
    AiSwitchUpdate,
)
from aptum_api.modules.ai_settings.service import AiSettingsService
from aptum_api.modules.users.models import User


class SecretSafeRoute(APIRoute):
    def get_route_handler(self) -> Callable:
        handle = super().get_route_handler()

        async def handle_without_echo(request: Request) -> Response:
            try:
                return await handle(request)
            except RequestValidationError as exc:
                errors = [
                    {key: error[key] for key in ("type", "loc", "msg")}
                    for error in exc.errors()
                ]
                raise RequestValidationError(errors) from None

        return handle_without_echo


router = APIRouter(
    prefix="/users/me/ai-settings", tags=["users"], route_class=SecretSafeRoute
)


@router.get("")
def read_my_ai_settings(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> AiSettingsRead:
    """The caller's AI provider, model and the last 4 characters of their key, all null until one is saved,
    and whether AI is turned on.
    The key itself is never returned. 401 bad token; 403 inactive user."""
    return AiSettingsService(db).read(user.id)


@router.post("/models")
def list_my_ai_models(
    data: AiModelsRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AiModelsRead:
    """The models the provider offers right now, and the one to preselect. Without `api_key` it uses
    the saved key, only for the saved provider.

    400 no key for this provider, or the provider refused or did not answer; 401 bad token;
    403 inactive user; 409 the saved key can no longer be read."""
    return AiSettingsService(db).models(user.id, data)


@router.put("")
def save_my_ai_settings(
    data: AiSettingsUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AiSettingsRead:
    """Sends one tiny request to the model, billed by the provider, and saves the provider, model and
    API key (encrypted) only if it succeeds. Without `api_key` the saved one is kept.

    400 no key for this provider, or the provider refused or did not answer; 401 bad token;
    403 inactive user; 409 the saved key can no longer be read or changed meanwhile;
    503 when the data directory cannot be written."""
    return AiSettingsService(db).save(user.id, data)


@router.patch("")
def switch_my_ai(
    data: AiSwitchUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AiSettingsRead:
    """Turns the AI features of the caller on or off. The key stays saved, and while AI is off nothing is
    sent to the provider for them.

    400 no key saved; 401 bad token; 403 inactive user."""
    return AiSettingsService(db).switch(user.id, data)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_ai_settings(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> None:
    """Removes the caller's key. 401 bad token; 403 inactive user."""
    AiSettingsService(db).delete(user.id)
