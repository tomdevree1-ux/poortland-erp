namespace Poortland.Api.Data;

// Electronic and manual signing of quotes (migration 0077, TS-05 section 6).
// English names: the platform moves to English (Tom, 7 Dec 2026). The columns follow the
// tables as created in 0077; these entities do not use BasisEntiteit (Dutch audit columns).

public static class SigningStatus
{
    public const string Draft = "draft";
    public const string Sent = "sent";
    public const string AwaitingSignature = "awaiting_signature";
    public const string Signed = "signed";
    public const string Withdrawn = "withdrawn";
    public const string CancelledByClient = "cancelled_by_client";
    public const string Superseded = "superseded";
    public static readonly string[] Open = [Sent, AwaitingSignature];
}

public class SigningDocument
{
    public Guid Id { get; set; }
    public Guid QuoteId { get; set; }
    public Guid GroupId { get; set; }
    public string Kind { get; set; } = "quote";
    public string Title { get; set; } = "";
    public string Lang { get; set; } = "nl";
    public int Version { get; set; }
    public string Status { get; set; } = SigningStatus.Draft;
    public string Provider { get; set; } = "own";
    public string? RecipientEmail { get; set; }
    public Guid? SentBy { get; set; }
    public DateTimeOffset? SentAt { get; set; }
    public DateTimeOffset? ReminderSentAt { get; set; }
    public string? TokenHash { get; set; }
    public DateTimeOffset? TokenExpiresAt { get; set; }
    public string? SourcePdfPath { get; set; }
    public string? ContentHash { get; set; }
    public string? SignatureField { get; set; }
    public DateTimeOffset? SignedAt { get; set; }
    public string? SignerName { get; set; }
    public string? SignerIp { get; set; }
    public string? SignerUserAgent { get; set; }
    public string? SignedPdfPath { get; set; }
    public string? PdfHash { get; set; }
    public string? ManualChannel { get; set; }
    public string? ManualNote { get; set; }
    public Guid? UploadedBy { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

public class SigningCode
{
    public Guid Id { get; set; }
    public Guid DocumentId { get; set; }
    public string CodeHash { get; set; } = "";
    public string SentTo { get; set; } = "";
    public DateTimeOffset ExpiresAt { get; set; }
    public int Attempts { get; set; }
    public DateTimeOffset? UsedAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public class SigningEvent
{
    public Guid Id { get; set; }
    public Guid DocumentId { get; set; }
    public string Action { get; set; } = "";
    public string? OldStatus { get; set; }
    public string? NewStatus { get; set; }
    public string ActorType { get; set; } = "staff";
    public Guid? ActorId { get; set; }
    public string? Ip { get; set; }
    public string? UserAgent { get; set; }
    public int? DocumentVersion { get; set; }
    public string? Description { get; set; }
    public string? MailProviderId { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public class SigningInvalidAttempt
{
    public Guid Id { get; set; }
    public string IpHash { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; }
}
