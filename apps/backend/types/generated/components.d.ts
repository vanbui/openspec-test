import type { Schema, Struct } from '@strapi/strapi';

export interface LmsRubricTier extends Struct.ComponentSchema {
  collectionName: 'components_lms_rubric_tiers';
  info: {
    description: 'One scored level of a writing criterion';
    displayName: 'Rubric tier';
  };
  attributes: {
    description: Schema.Attribute.Text & Schema.Attribute.Required;
    points: Schema.Attribute.Integer & Schema.Attribute.Required;
  };
}

export interface LmsTestOption extends Struct.ComponentSchema {
  collectionName: 'components_lms_test_options';
  info: {
    description: 'One answer option of an online test question';
    displayName: 'Test option';
  };
  attributes: {
    image: Schema.Attribute.Media<'images'> & Schema.Attribute.Private;
    isCorrect: Schema.Attribute.Boolean &
      Schema.Attribute.Private &
      Schema.Attribute.DefaultTo<false>;
    text: Schema.Attribute.Text &
      Schema.Attribute.CustomField<'global::math-markdown-inline'>;
  };
}

declare module '@strapi/strapi' {
  export namespace Public {
    export interface ComponentSchemas {
      'lms.rubric-tier': LmsRubricTier;
      'lms.test-option': LmsTestOption;
    }
  }
}
