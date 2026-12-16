#!/bin/bash

# This script overlays the new code from the source repo onto the existing code in the target repo.
#
# Make sure that you have created a new branch in the target repo before running this script. 
# The new branch should be based on the latest commit of the main branch of the target repo.
#
# Review the commands below, especially the Git checkout URLs for the source and destination repos, 
# then run this script to overlay the new code on top of the existing code in this repo 


cd ..
rm -rf overlay-target-repo
git clone https://github.com/bproton-dev/csrm.git overlay-target-repo
cd overlay-target-repo
# v2.0 is the example branch name for the overlay. You can change it to whatever you want.
git checkout v2.0

cd ..
rm -rf overlay-source-repo
git clone https://github.com/vanbui/openspec-test.git overlay-source-repo
cd overlay-source-repo
rm -rf .git

cd ../overlay-target-repo/ && rm -rf apps && rm -rf .planning && rm -rf docs && rm -rf docker && rm -rf scripts
rsync -av --remove-source-files ../overlay-source-repo/ ./

# devs/interns who are given access to bproton-dev/csrm should not need to know the current LMS roadmap
rm -rf .planning/workstreams/lms
git checkout .planning/workstreams/lms
# devs/interns who are given access to bproton-dev/csrm should not need to have the v2 LMS code
rm -rf apps/lms
git checkout apps/lms

pnpm --dir apps/lms api:generate

rm -rf overlay-onto-bproton-dev-csrm.sh
rm -rf overlay-onto-openspec-test.sh

git diff apps/backend/.env.example
git diff apps/csrm/.env.example
git diff apps/lms/.env.example
git diff docker/.env.example
git diff docker/showcase/showcase.env.example

echo "Overlay complete. Please review the changes above and commit them if everything looks good."
echo "Check the .env diffs above to see if there is any newly introduced environment variables."
