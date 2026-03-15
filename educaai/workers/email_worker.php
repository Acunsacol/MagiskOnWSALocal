<?php

require_once __DIR__ . '/vendor/autoload.php';

use EducaAI\{Config, Logger};
use Predis\Client as Redis;
use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\SMTP;
use PHPMailer\PHPMailer\Exception as MailException;

Logger::info("Email Worker started");

$redis = new Redis([
    'scheme' => 'tcp',
    'host'   => Config::redis()['host'],
    'port'   => Config::redis()['port'],
]);

$smtpConfig = Config::smtp();

function sendEmail(array $job, array $smtp): bool
{
    // If SMTP not configured, just log it
    if (empty($smtp['user'])) {
        Logger::info("SMTP not configured — simulating email to {$job['to']}: {$job['subject']}");
        return true;
    }

    $mail = new PHPMailer(true);
    try {
        $mail->isSMTP();
        $mail->Host       = $smtp['host'];
        $mail->SMTPAuth   = true;
        $mail->Username   = $smtp['user'];
        $mail->Password   = $smtp['pass'];
        $mail->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
        $mail->Port       = $smtp['port'];
        $mail->CharSet    = 'UTF-8';
        $mail->Timeout    = 15;

        $mail->setFrom($smtp['from'], $smtp['from_name']);
        $mail->addAddress($job['to']);
        $mail->Subject = $job['subject'];

        // Build HTML body
        $htmlBody = buildEmailHtml($job['subject'], $job['body'], $job['template_data'] ?? []);
        $mail->isHTML(true);
        $mail->Body    = $htmlBody;
        $mail->AltBody = strip_tags($job['body']);

        $mail->send();
        Logger::info("Email sent to {$job['to']}: {$job['subject']}");
        return true;
    } catch (MailException $e) {
        Logger::error("Mail error to {$job['to']}: " . $mail->ErrorInfo);
        return false;
    }
}

function buildEmailHtml(string $subject, string $body, array $data): string
{
    $appUrl   = Config::appUrl();
    $bodyHtml = nl2br(htmlspecialchars($body));

    $template = $data['template'] ?? 'default';
    $emoji = match($template) {
        'welcome_student'  => '🎓',
        'welcome_director' => '🏛️',
        'achievement'      => '🏆',
        'inactivity'       => '👋',
        'teacher_tip'      => '💡',
        'teacher_alert'    => '⚠️',
        'dropout_alert'    => '🚨',
        default            => '📧',
    };

    return <<<HTML
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #0f172a; }
  .wrapper { max-width: 600px; margin: 0 auto; padding: 40px 20px; }
  .card { background: #1e293b; border-radius: 16px; overflow: hidden; }
  .header { background: linear-gradient(135deg, #3b82f6 0%, #10b981 100%); padding: 32px; text-align: center; }
  .logo { font-size: 28px; font-weight: 900; color: white; letter-spacing: -1px; }
  .emoji { font-size: 40px; display: block; margin-bottom: 8px; }
  .body { padding: 32px; color: #cbd5e1; line-height: 1.6; font-size: 15px; }
  .body p { margin-bottom: 16px; }
  .cta { display: inline-block; background: #3b82f6; color: white; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; margin-top: 8px; }
  .footer { padding: 20px 32px; text-align: center; color: #475569; font-size: 12px; border-top: 1px solid #334155; }
</style>
</head>
<body>
<div class="wrapper">
  <div class="card">
    <div class="header">
      <span class="emoji">{$emoji}</span>
      <div class="logo">EDUCA.AI</div>
    </div>
    <div class="body">
      <p>{$bodyHtml}</p>
      <a href="{$appUrl}" class="cta">Ir a EDUCA.AI</a>
    </div>
    <div class="footer">
      © 2024 EDUCA.AI — Instituto Creator Platform<br>
      Este mensaje fue generado automáticamente por el agente de IA.
    </div>
  </div>
</div>
</body>
</html>
HTML;
}

Logger::info("Email worker ready, listening...");

while (true) {
    try {
        $result = $redis->blpop(['educaai:email_queue'], 10);
        if (!$result) continue;

        $job = json_decode($result[1], true);
        if (!$job || empty($job['to'])) {
            Logger::warn("Invalid email job");
            continue;
        }

        $success = sendEmail($job, $smtpConfig);

        if (!$success) {
            $failCount = ($job['fail_count'] ?? 0) + 1;
            if ($failCount <= 3) {
                $job['fail_count'] = $failCount;
                $redis->rpush('educaai:email_queue', [json_encode($job)]);
                Logger::info("Email requeued (attempt {$failCount}/3)");
            }
        }

        usleep(200000); // 200ms delay between emails to avoid rate limits
    } catch (\Throwable $e) {
        Logger::error("Email worker error: " . $e->getMessage());
        sleep(2);
    }
}
