begin;

-- Scope this rule to the app's message bucket. Other buckets and the
-- existing membership, object-owner and upload policies remain in force.
create policy roda_message_files_no_user_sign on storage.objects
  as restrictive for select to authenticated
  using (
    bucket_id <> 'message-files'
    or not storage.allow_any_operation(array[
      'object.sign', 'object.sign_many', 'render.image_sign'
    ])
  );

commit;
