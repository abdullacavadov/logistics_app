<?php

return [

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'posta_guvercini' => [
        'base_url' => env('PG365_API_URL'),
        'public_key' => env('PG365_PUBLIC_KEY'),
        'private_key' => env('PG365_PRIVATE_KEY'),
        'originator' => env('PG365_ORIGINATOR'),
        'purpose' => env('PG_SMS_PURPOSE', 'INF'),
        'encoding' => env('PG365_ENCODING', 'LATIN'),
        'sms_type' => env('PG365_SMS_TYPE', 'SMS'),
        'report_label' => env('PG365_REPORT_LABEL', 'LogisticsApp phone verification'),
        'otp_template' => env('PG365_OTP_TEMPLATE', 'LogisticsApp tesdiq kodu: {code}. Kod 5 deqiqe erzinde etibarlidir.'),
    ],

    'frontend_url' => env('FRONTEND_URL', env('APP_URL')),

    'kapital_bank' => [
        'base_url' => env('KAPITAL_BANK_API_URL'),
        'username' => env('KAPITAL_BANK_USERNAME'),
        'password' => env('KAPITAL_BANK_PASSWORD'),
    ],

];
