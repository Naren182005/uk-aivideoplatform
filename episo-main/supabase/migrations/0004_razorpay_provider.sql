-- Allow 'razorpay' as a payment provider alongside 'demo' and 'bkash'.
alter table public.payments drop constraint if exists payments_provider_check;
alter table public.payments add constraint payments_provider_check check (provider in ('demo', 'bkash', 'razorpay'));
