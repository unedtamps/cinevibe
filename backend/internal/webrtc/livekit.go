package webrtc

import (
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/livekit/protocol/auth"
	"github.com/nedo/cine-vibe-backend/config"
)

type LiveKitService struct {
	cfg config.LiveKitConfig
}

func NewLiveKitService(cfg config.LiveKitConfig) *LiveKitService {
	return &LiveKitService{cfg: cfg}
}

func boolPtr(b bool) *bool { return &b }

func (s *LiveKitService) GenerateToken(userID uuid.UUID, roomID uuid.UUID, displayName string, isMaster bool) (string, error) {
	grant := &auth.VideoGrant{
		RoomJoin:       true,
		Room:           roomID.String(),
		CanPublish:     boolPtr(true),
		CanSubscribe:   boolPtr(true),
		CanPublishData: boolPtr(true),
	}

	at := auth.NewAccessToken(s.cfg.APIKey, s.cfg.APISecret)
	at.SetIdentity(userID.String())
	at.SetName(displayName)
	at.SetVideoGrant(grant)
	at.SetValidFor(24 * time.Hour)

	metadata := fmt.Sprintf(`{"is_master":%t}`, isMaster)
	at.SetMetadata(metadata)

	return at.ToJWT()
}
