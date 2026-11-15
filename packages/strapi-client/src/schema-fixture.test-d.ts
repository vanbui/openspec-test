// Compile-only fixture: a client is bound to the schema it was created with.
import { createStrapiClient } from './client';

type CsrmLikePaths = {
  '/applications': {
    get: { responses: { 200: { content: { 'application/json': { data: { name: string }[] } } } } };
  };
};

type LmsLikePaths = {
  '/lms-classes': {
    get: { responses: { 200: { content: { 'application/json': { data: { title: string }[] } } } } };
  };
};

const options = { baseUrl: 'https://strapi.example.test/api', getHeaders: async () => undefined };
const csrm = createStrapiClient<CsrmLikePaths>(options);
const lms = createStrapiClient<LmsLikePaths>(options);

export async function crossSchemaRequestsDoNotCompile(): Promise<void> {
  // @ts-expect-error An LMS path is not an endpoint of the CSRM schema.
  await csrm.GET('/lms-classes');
  // @ts-expect-error A CSRM path is not an endpoint of the LMS schema.
  await lms.GET('/applications');

  const { data: applications } = await csrm.GET('/applications');
  const firstApplication: string | undefined = applications?.data[0]?.name;
  // @ts-expect-error A CSRM response does not carry the LMS response shape.
  const wrongField: string | undefined = applications?.data[0]?.title;

  const { data: classes } = await lms.GET('/lms-classes');
  const firstClass: string | undefined = classes?.data[0]?.title;
  void [firstApplication, wrongField, firstClass];
}
